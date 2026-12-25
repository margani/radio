import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const source = /^ {4}function sleepState\([\s\S]*?^ {4}}$/m.exec(html)?.[0];

test('the sleep timer keeps the volume until the end, fades out and is then over', () => {
  assert.ok(source, 'sleepState not found');
  const sleep = new Function(`${source}; return sleepState;`)();
  assert.deepEqual(sleep(15 * 60000, 20000), { minutes: 15, gain: 1, over: false });
  assert.deepEqual(sleep(20000, 20000), { minutes: 1, gain: 1, over: false });
  assert.deepEqual(sleep(5000, 20000), { minutes: 1, gain: 0.25, over: false });
  assert.deepEqual(sleep(-300, 20000), { minutes: 0, gain: 0, over: true });
});
