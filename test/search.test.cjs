const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const { name, version } = require('../package.json');
const read = ext => readFileSync(require.resolve('../' + name + ext), 'utf8');
const script = read('.user.js');
const flush = () => new Promise(resolve => setImmediate(resolve));

test('the update manifest matches the bundled userscript', () => {
  const metadata = read('.meta.js');
  assert.ok(script.startsWith(metadata));
  assert.ok(metadata.includes('@version      ' + version));
  const prefix = 'https://raw.githubusercontent.com/Castor6/' + name + '/main/' + name;
  assert.ok(metadata.includes('@updateURL    ' + prefix + '.meta.js'));
  assert.ok(metadata.includes('@downloadURL  ' + prefix + '.user.js'));
  assert.doesNotMatch(script, /127\.0\.0\.1|localhost|\/\* LIBRARY \*\//);
});

function setup(t) {
  const { window } = new JSDOM('<!doctype html><body><textarea></textarea></body>', {
    runScripts: 'outside-only'
  });
  t.after(() => window.close());
  const doc = window.document;
  const find = selector => doc.querySelector(selector);
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(script);
  const key = (key, opts = {}, type = 'keydown') => {
    const event = new window.KeyboardEvent(type, {key, bubbles: true, cancelable: true, ...opts});
    doc.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  };
  let submissions = 0;
  async function open(beforeRows = () => {}, folders) {
    const panel = doc.createElement('div');
    panel.className = 'collection-m-exp';
    panel.innerHTML = '<div class="title">添加到收藏夹<i class="close"></i></div>' +
      '<div class="content"><ul></ul></div>' +
      '<div class="bottom"><button class="submit-move" disabled>确定</button></div>';
    doc.body.append(panel);
    await flush();
    const input = find('.bfq-bar input');
    assert.equal(doc.activeElement, input);
    find('.close').onclick = () => panel.remove();
    find('button').onclick = () => submissions++;
    panel.onchange = () => { find('button').disabled = !find(':checked'); };
    beforeRows();
    const titles = folders ?? ['绘画', '绘画入门', '3D 模型', '音乐', 'Example',
      ...Array.from({length: 95}, (_, i) => '示例' + i)];
    find('ul').innerHTML = titles.map(title =>
      '<li><label><input type="checkbox"><span class="fav-title">' + title + '</span></label></li>'
    ).join('');
    await flush();
    return input;
  }
  function type(value) {
    const input = find('.bfq-bar input');
    input.value = value;
    input.dispatchEvent(new window.Event('input', {bubbles: true}));
  }
  return {
    doc, key, type, open,
    rows: () => [...doc.querySelectorAll('li:not([data-bfq-hidden])')].map(row => row.textContent),
    current: () => find('[data-bfq-active]')?.textContent,
    selected: () => doc.querySelectorAll(':checked').length,
    submissions: () => submissions
  };
}

test('pinyin starts at the first Han character and follows consecutive initials', async t => {
  const {open, type, rows} = setup(t);
  await open(undefined, ['光圈', '国画入门', '摄影', '风光', '阳光清晨', 'AI 光影']);
  type('G');
  assert.deepEqual(rows(), ['光圈', '国画入门', 'AI 光影']);
  type('gq');
  assert.deepEqual(rows(), ['光圈']);
  type('gY');
  assert.deepEqual(rows(), ['AI 光影']);
  for (const query of ['q', 'hr', 'gr', 'ng', 'uang', 'quan']) {
    type(query);
    assert.deepEqual(rows(), [], query);
  }
  type('guangq');
  assert.deepEqual(rows(), ['光圈']);
});

test('literal Chinese and English keywords still match anywhere in a name', async t => {
  const {open, type, rows} = setup(t);
  await open(undefined, ['日常摄影', 'AI 设计', 'Design notes', '我的 GIT 笔记']);
  type('摄影');
  assert.deepEqual(rows(), ['日常摄影']);
  type('SiGn');
  assert.deepEqual(rows(), ['Design notes']);
  type('g');
  assert.deepEqual(rows(), ['Design notes', '我的 GIT 笔记']);
  type('sj');
  assert.deepEqual(rows(), ['AI 设计']);
  type('aisj');
  assert.deepEqual(rows(), ['AI 设计']);
});

test('the opening E does not leak into search, and later e input works', async t => {
  const {key, open, type, rows, current} = setup(t);
  key('e');
  const box = await open();
  assert.equal(current(), '绘画');
  const insert = () => box.dispatchEvent(new box.ownerDocument.defaultView.InputEvent('beforeinput', {
    data: 'e', inputType: 'insertText', bubbles: true, cancelable: true
  }));
  assert.equal(insert(), false);
  key('e', {}, 'keyup');
  key('e');
  assert.equal(insert(), true);
  type('ex');
  assert.deepEqual(rows(), ['Example']);
});

test('early arrows move on arrival without replaying Space or Enter', async t => {
  const {doc, open, key, type, current, selected, submissions} = setup(t);
  await open(() => {
    assert.equal(doc.querySelector('.bfq-bar span').textContent, '加载中');
    type('hh');
    key('ArrowDown');
    key(' ');
    key('Enter');
  });
  assert.equal(current(), '绘画入门');
  assert.equal(selected(), 0);
  assert.equal(submissions(), 0);
  key('ArrowUp');
  assert.equal(current(), '绘画');
  key('ArrowUp');
  assert.equal(current(), '绘画入门');
  key(' ');
  assert.equal(doc.querySelector('input:checked').closest('li').textContent, current());
});

test('editing the query resets pending movement and an empty result stays empty', async t => {
  const {open, key, type, current, rows} = setup(t);
  await open(() => {
    key('ArrowUp');
    type('hh');
  });
  assert.equal(current(), '绘画');
  key('Escape');
  await open(() => {
    type('zzz');
    key('ArrowDown');
  });
  assert.equal(rows().length, 0);
  assert.equal(current(), undefined);
  type('hh');
  assert.equal(current(), '绘画');
});

test('partial search, arrows, multi-select and submit work across reopens', async t => {
  const {key, open, type, rows, current, selected, submissions, doc} = setup(t);
  for (let i = 0; i < 2; i++) {
    const input = await open();
    assert.equal(rows().length, 100);
    key('Enter');
    assert.equal(submissions(), i);
    type('hh');
    assert.deepEqual(rows(), ['绘画', '绘画入门']);
    assert.equal(current(), '绘画');
    key('ArrowDown');
    assert.equal(current(), '绘画入门');
    key('ArrowUp');
    assert.equal(current(), '绘画');
    type('hhr');
    assert.deepEqual(rows(), ['绘画入门']);
    key(' ');
    assert.equal(selected(), 1);
    assert.equal(input.selectionStart, input.selectionEnd);
    type('3dm');
    assert.equal(current(), '3D 模型');
    key(' ');
    assert.equal(selected(), 2);
    key(' ');
    assert.equal(selected(), 1);
    type('绘画');
    assert.equal(rows().length, 2);
    type('huihuaru');
    assert.equal(current(), '绘画入门');
    type('yy');
    assert.equal(current(), '音乐');
    type('zzz');
    assert.equal(current(), undefined);
    key(' ');
    assert.equal(selected(), 1);
    key('Enter');
    assert.equal(submissions(), i + 1);
    key('Escape');
    assert.equal(doc.querySelector('.bfq-bar'), null);
  }
});

test('Space toggles a folder without selecting the query or moving the caret', async t => {
  const {doc, open, type, key, selected} = setup(t);
  const input = await open(undefined, ['光圈']);
  type('gq');
  for (const [position, checked] of [[2, 1], [1, 0]]) {
    input.setSelectionRange(position, position);
    assert.equal(key(' '), true);
    assert.equal(selected(), checked);
    assert.equal(doc.activeElement, input);
    assert.equal(input.value, 'gq');
    assert.equal(input.selectionStart, position);
    assert.equal(input.selectionEnd, position);
  }
});

test('IME choices do not submit and player shortcuts stay outside search', async t => {
  const {doc, key, open, selected, submissions} = setup(t);
  let playerKeys = 0;
  doc.addEventListener('keydown', () => playerKeys++);
  await open();
  key(' ', {isComposing: true});
  assert.equal(selected(), 0);
  key(' ');
  key('Enter', {isComposing: true});
  assert.equal(submissions(), 0);
  assert.equal(playerKeys, 0);
  doc.querySelector('textarea').focus();
  assert.equal(key(' '), false);
  assert.equal(playerKeys, 1);
});
