import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('stopping also cancels the station the needle has just reached', () => {
  const source = /^ {4}function stopPlaying\([\s\S]*?^ {4}}$/m.exec(html)?.[0];
  assert.ok(source, 'stopPlaying not found');
  const cancelled = [];
  const turning = new Function('clearTimeout', 'commitTimer', 'turning', 'wanted', 'reconnect', 'audio', 'setBuffering', 'renderPlayer', 'stopStatic',
    `${source}\nstopPlaying(); return turning;`)(
    (t) => cancelled.push(t), 'pending', true, true, { stop() {} }, { pause() {} }, () => {}, () => {}, () => {});
  assert.deepEqual(cancelled, ['pending']);
  assert.equal(turning, false);
});
