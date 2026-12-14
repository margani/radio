import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

function fitScale(...args) {
  const source = /^ {4}function fitScale\([\s\S]*?^ {4}}$/m.exec(html)?.[0];
  assert.ok(source, 'fitScale not found');
  return new Function(`${source}; return fitScale;`)()(...args);
}

test('an ordinary window keeps the small radio', () => {
  assert.equal(fitScale(1280, 800, 460, 316, false), 1);
  assert.equal(fitScale(390, 844, 366, 316, false), 1);
});

test('a TV-sized window or full screen fills it without overflowing', () => {
  for (const [width, height, full] of [[1920, 1080, false], [3840, 2160, false], [1280, 720, true]]) {
    const scale = fitScale(width, height, 460, 316, full);
    assert.ok(scale > 1.5, `${width}x${height}: ${scale}`);
    assert.ok(460 * scale <= width && 316 * scale <= height, `${width}x${height} overflows`);
  }
});

test('it never shrinks below normal size', () => {
  assert.equal(fitScale(960, 540, 460, 700, true), 1);
});
