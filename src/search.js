// ==UserScript==
// @name         B 站收藏夹快搜
// @namespace    local.bili.favorite-search
// @version      {{version}}
// @homepageURL  https://github.com/Castor6/bilibili-favorite-search
// @downloadURL  https://raw.githubusercontent.com/Castor6/bilibili-favorite-search/main/bilibili-favorite-search.user.js
// @updateURL    https://raw.githubusercontent.com/Castor6/bilibili-favorite-search/main/bilibili-favorite-search.meta.js
// @description  按 E 打开原生收藏夹，实时搜索名称、拼音或首字母。↑↓ 移动，空格勾选，回车确定。
// @match        https://www.bilibili.com/video/*
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  const panelSelector = '.collection-m-exp';
  const installed = new WeakSet();
  const keys = new WeakMap();
  const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
  let dictionary, openingWithE = false;
  window.addEventListener('blur', () => { openingWithE = false; });

  function searchKeys(name) {
    const literal = normalize(name);
    if (!/\p{Script=Han}/u.test(name)) return {literal, prefixes: []};
    dictionary ??= loadPinyin();
    const parts = dictionary.pinyin(name, {type: 'all', toneType: 'none'});
    const han = parts.filter(part => part.isZh);
    // Start at the first Chinese character, even after a Latin or numeric label.
    const prefixes = [
      han.map(part => part.first).join(''),
      han.map(part => part.pinyin).join('')
    ];
    // Keep mixed abbreviations such as "3dm" for "3D 模型".
    if (han.length !== parts.length) {
      prefixes.push(normalize(parts.map(part => part.first).join('')));
    }
    return {literal, prefixes};
  }

  function matches({literal, prefixes}, query) {
    return literal.includes(query) || prefixes.some(prefix => prefix.startsWith(query));
  }

  // Keep player hotkeys out of the search box, including while choosing IME candidates.
  for (const type of ['keydown', 'keypress', 'keyup']) {
    window.addEventListener(type, event => {
      const handler = keys.get(event.target);
      // The player can mount and focus our input before the E key produces text.
      if (type === 'keydown' && !event.repeat) {
        openingWithE = !handler && event.key.toLowerCase() === 'e' &&
          !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey;
      }
      if (type === 'keyup' && event.key.toLowerCase() === 'e') openingWithE = false;
      if (!handler) return;
      event.stopImmediatePropagation();
      if (openingWithE && event.key.toLowerCase() === 'e') {
        event.preventDefault();
        return;
      }
      if (type === 'keydown' && !event.isComposing && event.keyCode !== 229) handler(event);
    }, true);
  }

  function mount(panel) {
    const header = panel.querySelector('.title');
    if (!header || installed.has(panel)) return;
    installed.add(panel);
    const bar = document.createElement('div');
    bar.className = 'bfq-bar';
    bar.innerHTML = `<input type="text" autocomplete="off" spellcheck="false" placeholder="搜索收藏夹 · 名称 / 拼音 / 首字母" aria-label="搜索收藏夹"><span role="status"></span>`;
    const input = bar.querySelector('input');
    const count = bar.querySelector('span');
    header.after(bar);
    let active, visible = [], composing = false, navigating = openingWithE;
    let loading = true, pendingMoves = 0;
    const cache = new Map();

    function highlight(row) {
      active?.removeAttribute('data-bfq-active');
      active = row;
      if (!row) return;
      if (navigating || input.value) row.setAttribute('data-bfq-active', '');
      row.scrollIntoView({block: 'nearest', inline: 'nearest'});
    }

    function move(delta) {
      navigating = true;
      if (loading) {
        pendingMoves += delta;
        return;
      }
      if (!visible.length) return;
      const index = Math.max(0, visible.indexOf(active)) + delta;
      highlight(visible[((index % visible.length) + visible.length) % visible.length]);
    }

    function render(reset = false) {
      if (reset) {
        navigating = false;
        pendingMoves = 0;
      }
      const query = normalize(input.value);
      const titles = panel.querySelectorAll('li .fav-title');
      loading = !titles.length;
      visible = [];
      for (const title of titles) {
        const row = title.closest('li');
        const name = title.title || title.textContent.trim();
        if (query && !cache.has(name)) cache.set(name, searchKeys(name));
        const match = !query || matches(cache.get(name), query);
        row.toggleAttribute('data-bfq-hidden', !match);
        if (match) visible.push(row);
      }
      count.textContent = loading ? '加载中' : visible.length ? visible.length + '/' + titles.length : '无匹配';
      if (!loading && pendingMoves) {
        move(pendingMoves);
        pendingMoves = 0;
      } else {
        highlight(!reset && visible.includes(active) ? active : visible[0]);
      }
    }

    input.addEventListener('beforeinput', event => {
      if (openingWithE && event.inputType === 'insertText' && /^[Ee]$/.test(event.data)) {
        event.preventDefault();
      }
    });
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => { composing = false; render(true); });
    input.addEventListener('input', () => { if (!composing) render(true); });
    keys.set(input, event => {
      if (composing || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key;
      if (!['ArrowDown', 'ArrowUp', ' ', 'Enter', 'Escape'].includes(key)) return;
      event.preventDefault();
      if (event.repeat && !key.startsWith('Arrow')) return;
      if (key === 'Escape') {
        panel.querySelector('.title .close')?.click();
      } else if (key === 'ArrowDown' || key === 'ArrowUp') {
        move(key === 'ArrowDown' ? 1 : -1);
      } else if (loading) {
        // Never replay a toggle or a submission against unseen rows.
        return;
      } else if (key === 'Enter') {
        const button = panel.querySelector('.bottom button.submit-move');
        if (button && !button.disabled && !button.classList.contains('disable')) button.click();
      } else if (key === ' ' && active && panel.contains(active)) {
        const checkbox = active.querySelector('input[type="checkbox"]');
        if (!checkbox || checkbox.disabled) return;
        checkbox.click();
        input.focus({preventScroll: true});
        input.select();
      }
    });
    // Bilibili loads the rows after displaying the dialog.
    new MutationObserver(changes => {
      if (changes.some(change => !bar.contains(change.target))) render();
    }).observe(panel, {subtree: true, childList: true, characterData: true});
    render();
    input.focus({preventScroll: true});
  }

  function start() {
    const style = document.createElement('style');
    style.textContent = `
    .collection-m-exp:has(.bfq-bar) {height:auto!important;max-height:94vh;overflow-y:auto}
    .collection-m-exp .bfq-bar {position:relative;margin:12px 20px 4px;line-height:34px}
    .collection-m-exp .bfq-bar input {display:block;box-sizing:border-box;width:100%;height:34px;
      padding:0 59px 0 10px;font:13px system-ui;color:inherit;background:transparent;
      border:1px solid #aeb7c1;border-radius:7px;outline:none}
    .collection-m-exp .bfq-bar input:focus {border-color:#00aeec;box-shadow:0 0 0 2px #00aeec1a}
    .collection-m-exp .bfq-bar span {position:absolute;right:10px;top:0;color:#87929c;font-size:12px;pointer-events:none}
    .collection-m-exp li[data-bfq-hidden] {display:none!important}
    .collection-m-exp .content li[data-bfq-active] .fav-title {color:var(--brand_blue, #00aeec)!important}
    `;
    document.head.append(style);
    document.querySelectorAll(panelSelector).forEach(mount);
    new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches(panelSelector)) mount(node);
          else if (node.matches('.title') && node.parentElement?.matches(panelSelector)) mount(node.parentElement);
          else if (node.firstElementChild) node.querySelectorAll(panelSelector).forEach(mount);
        }
      }
    }).observe(document.body, {childList: true, subtree: true});
  }
  if (document.body && document.head) start();
  else document.addEventListener('DOMContentLoaded', start, {once: true});

  // Load the bundled dictionary locally only when a query is entered.
  function loadPinyin() {
    const exports = {}, module = {exports};
    /* LIBRARY */
    return module.exports;
  }
})();
