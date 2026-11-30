import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root));
const html = read('index.html').toString();

test('the page can be installed: manifest, icons and service worker', () => {
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(html, /serviceWorker\.register\('\/sw\.js'\)/);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const { src, sizes } of manifest.icons) {
    const png = read(`.${src}`);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});

// cache.addAll rejects as a whole if one entry is missing, so the app would
// silently never work offline.
test('every file the service worker precaches exists', () => {
  const list = /const SHELL = (\[[\s\S]*?\]);/.exec(read('sw.js').toString())[1];
  const shell = JSON.parse(list.replaceAll("'", '"').replace(/,\s*\]/, ']'));
  assert.ok(shell.length > 3);
  for (const path of shell) {
    assert.ok(existsSync(new URL(path === '/' ? 'index.html' : `.${path}`, root)), path);
  }
});

test('no development CDN or hosted font is loaded', () => {
  assert.doesNotMatch(html, /cdn\.tailwindcss\.com|fonts\.googleapis\.com|placehold\.co/);
});

const stepSource = /^ {4}function stepChannel\([\s\S]*?^ {4}}$/m.exec(html)?.[0];

test('previous and next walk the list and wrap around', () => {
  assert.ok(stepSource, 'stepChannel not found');
  const step = new Function(`${stepSource}; return stepChannel;`)();
  assert.equal(step(['a', 'b', 'c'], 'c', 1), 'a');
  assert.equal(step(['a', 'b', 'c'], 'a', -1), 'c');
  assert.equal(step(['a', 'b', 'c'], null, 1), 'a');
  assert.equal(step([], 'a', 1), null);
});
