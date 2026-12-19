// Guardia dell'inglese (piano Antigravity B4, 19/12/2026).
// 1. i18n-en.js non ha chiavi doppie: in un oggetto JS vince l'ultima, e due
//    traduzioni diverse dello stesso testo italiano nascondono un errore.
// 2. In index.html un titolo o un pulsante spezzato da <em>/<br> si traduce
//    pezzo per pezzo (i18n.js traduce ogni nodo di testo): ogni pezzo deve
//    avere la sua voce, o resta in italiano su un telefono inglese.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const I18n = require('../i18n.js');
const EN = require('../i18n-en.js');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const collapse = (text) => text.replace(/\s+/g, ' ').trim();
// Words that read the same in English (names of things, the brand).
const SAME = new Set(['account', 'email', 'US', 'US Plus', 'PLUS', 'Widget', 'Home', 'Video', 'Password', 'ELIMINA', 'App:']);
const decode = (text) => text.replace(/&#x([0-9a-f]+);/gi, (all, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&rsquo;/g, '’');

// The keys of `const EN = { … }` in source order: a small tokenizer that
// skips comments and reads whole strings, so an apostrophe inside a value
// never looks like the start of a key.
function keysInOrder(src) {
  const out = [];
  let i = src.indexOf('const EN = {') + 'const EN = {'.length;
  let depth = 1;
  let last = null; // the last string read at depth 1, waiting for a «:»
  while (i < src.length && depth > 0) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1, text = '';
      while (src[j] !== c) { if (src[j] === '\\') { text += src[j + 1]; j += 2; } else text += src[j++]; }
      last = depth === 1 ? { text, at: i } : null;
      i = j + 1;
      continue;
    }
    // A key written without quotes (Bacio: 'Kiss').
    const word = depth === 1 && /^[A-Za-zÀ-ÿ_$][\wÀ-ÿ$]*/.exec(src.slice(i, i + 80));
    if (word) { last = { text: word[0], at: i }; i += word[0].length; continue; }
    if (c === ':' && last) { out.push({ key: collapse(last.text), line: src.slice(0, last.at).split('\n').length }); last = null; }
    else if (c === '{' || c === '[' || c === '(') depth++;
    else if (c === '}' || c === ']' || c === ')') depth--;
    else if (!/\s/.test(c)) last = null;
    i++;
  }
  return out;
}

test('i18n-en.js: no Italian text appears twice as a key', () => {
  const keys = keysInOrder(read('i18n-en.js'));
  assert.equal(keys.length >= Object.keys(EN).length, true, `the scan sees every key (${keys.length} of ${Object.keys(EN).length})`);
  const seen = new Map();
  const twice = [];
  for (const { key, line } of keys) {
    if (seen.has(key)) twice.push(`${JSON.stringify(key)} (righe ${seen.get(key)} e ${line})`);
    else seen.set(key, line);
  }
  assert.deepEqual(twice, [], `chiavi doppie in i18n-en.js:\n${twice.join('\n')}`);
});

test('index.html: headings and buttons split by <em>/<br> have every piece in English', () => {
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const dict = I18n.compile(EN);
  const missing = [];
  const re = /<(h1|h2|h3|button)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(html))) {
    const [, tag, attrs, inner] = m;
    if (!/<(em|br|strong|b|i|span)\b/i.test(inner) || /translate="no"/.test(attrs)) continue;
    // Pieces inside translate="no" are names or what people wrote.
    const visible = inner.replace(/<(\w+)[^>]*translate="no"[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ');
    for (const piece of visible.split(/<[^>]+>/)) {
      const text = collapse(decode(piece));
      if (!/[A-Za-zÀ-ÿ]{2}/.test(text)) continue;
      if (!SAME.has(text) && I18n.lookup(dict, text) === null && !Object.values(EN).includes(text)) missing.push(`<${tag}> «${text}»`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], `pezzi senza inglese:\n${[...new Set(missing)].join('\n')}`);
});

test('public pages /invito and /elimina-account: every text has its English and the dictionary is loaded', () => {
  const dict = I18n.compile(EN);
  const missing = [];
  for (const file of ['invito.html', 'elimina-account.html']) {
    const html = read(file);
    assert.match(html, /<script src="\/i18n\.js" data-us-en="\/i18n-en\.js"><\/script>/, `${file} loads i18n.js before the body`);
    const body = html.slice(html.indexOf('<body')).replace(/<!--[\s\S]*?-->/g, '').replace(/<(\w+)[^>]*translate="no"[^>]*>[\s\S]*?<\/\1>/g, ' ');
    const pieces = body.split(/<[^>]+>/);
    for (const m of body.matchAll(/\s(?:aria-label|placeholder|title|alt)="([^"]+)"/g)) pieces.push(m[1]);
    for (const piece of pieces) {
      const text = collapse(decode(piece));
      if (!/[A-Za-zÀ-ÿ]{2}/.test(text) || SAME.has(text) || /^[—–-]$/.test(text)) continue;
      if (I18n.lookup(dict, text) === null) missing.push(`${file}: «${text}»`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], `senza inglese:\n${[...new Set(missing)].join('\n')}`);
});
