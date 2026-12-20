import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const isLive = /^ {4}const isLive = .*$/m.exec(html)?.[0] ?? '';
const streamDropped = /^ {4}function streamDropped\([\s\S]*?^ {4}}$/m.exec(html)?.[0];

// Whether an error from the stream starts the retrying.
function retries({ wanted = true, current = 's', heard = 'https://x/128', source = 'https://x/128' }) {
  assert.ok(streamDropped, 'streamDropped not found');
  let dropped = 0;
  new Function('wanted', 'heard', 'state', 'FILES_ID', 'channelById', 'sourceOf', 'setBuffering', 'reconnect', 'renderPlayer',
    `${isLive}\n${streamDropped}\nstreamDropped();`)(
    wanted, heard, { current }, 'files', (id) => (id === 's' ? { id } : undefined), () => source,
    () => {}, { dropped: () => dropped++ }, () => {});
  return dropped === 1;
}

test('only a stream that is wanted and was heard is retried', () => {
  assert.equal(retries({}), true);
  assert.equal(retries({ wanted: false }), false, 'paused by the user');
  assert.equal(retries({ source: 'https://x/64' }), false, 'a quality that never played');
  assert.equal(retries({ current: null, heard: null }), false, 'the current station was deleted');
});
