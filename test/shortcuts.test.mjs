import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const source = /^ {4}function shortcutFor\([\s\S]*?^ {4}}$/m.exec(html)?.[0];

function action(key, extra = {}, where = '') {
  assert.ok(source, 'shortcutFor not found');
  const shortcutFor = new Function(`${source}; return shortcutFor;`)();
  return shortcutFor({ key, code: '', ...extra }, where);
}

test('every key in the table does its action', () => {
  const table = {
    fav: ['b', 'B'], add: ['Insert'], full: ['f'], mute: ['m'], search: ['/'],
    louder: ['ArrowUp', '=', '+'], quieter: ['ArrowDown', '-'],
    prev: ['ArrowLeft', 'PageUp', 'p', ',', '<'], next: ['ArrowRight', 'PageDown', 'n', '.', '>'],
    first: ['Home'], last: ['End'], sleep: ['s', 'S'], songs: ['h', 'H'],
  };
  for (const [name, keys] of Object.entries(table)) {
    for (const key of keys) assert.equal(action(key), name, key);
  }
  for (let n = 0; n <= 9; n++) assert.equal(action(String(n)), `favorite${n}`);
});

test('the browser keeps its own shortcuts', () => {
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    for (const key of ['d', 'f', 'm', '-', '=', 'ArrowLeft', '1']) assert.equal(action(key, { [modifier]: true }), null, `${modifier} ${key}`);
  }
  assert.equal(action('F3'), null);
});

test('letters work on a Persian keyboard layout', () => {
  assert.equal(action('ذ', { code: 'KeyB' }), 'fav');
  assert.equal(action('۱', { code: 'Digit1' }), 'favorite1');
});

test('typing, sliders and the station list keep their keys', () => {
  for (const key of ['b', 'ArrowLeft', '1', '/']) assert.equal(action(key, {}, 'field'), null, key);
  for (const key of ['ArrowUp', 'ArrowRight', 'Home', 'PageDown']) assert.equal(action(key, {}, 'slider'), null, key);
  assert.equal(action('m', {}, 'slider'), 'mute');
  for (const key of ['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']) assert.equal(action(key, {}, 'list'), null, key);
  assert.equal(action('ArrowRight', {}, 'list'), 'next');
});

test('? opens the list of shortcuts, on a Persian layout too', () => {
  assert.equal(action('?', { code: 'Slash', shiftKey: true }), 'help');
  assert.equal(action('؟', { code: 'Slash', shiftKey: true }), 'help');
  assert.equal(action('/', { code: 'Slash' }), 'search');
  assert.equal(action('?', {}, 'field'), null);
});

test('the list in the app names every key', () => {
  const dialog = /<dialog[^>]*id="keys"[\s\S]*?<\/dialog>/.exec(html)?.[0] ?? '';
  const listed = [...dialog.matchAll(/<kbd>(.*?)<\/kbd>/g)].map((m) => m[1]);
  assert.ok(listed.length, 'no keys listed');
  for (const key of ['↑', '+', '=', '↓', '−', '←', '→', 'PgUp', 'PgDn', 'P', 'N', ',', '.', '&lt;', '&gt;']) {
    assert.ok(listed.includes(key), `${key} is not listed`);
  }
});
