const fs = require('node:fs');
const path = require('node:path');
const { name, version } = require('../package.json');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('src/search.js').replace('{{version}}', version);
const metadata = source.match(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\n/)?.[0];
if (!metadata || !source.includes('/* LIBRARY */')) throw new Error('Incomplete userscript template');

const license = read('node_modules/pinyin-pro/LICENSE');
const library = read('node_modules/pinyin-pro/dist/index.js');
const script = source.replace('/* LIBRARY */', () => '/* pinyin-pro\n' + license + '\n*/\n' + library + ';');
fs.writeFileSync(path.join(root, name + '.user.js'), script);
fs.writeFileSync(path.join(root, name + '.meta.js'), metadata);
