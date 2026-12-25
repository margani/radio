import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

function setup() {
  const source = /^ {4}function createReconnect\([\s\S]*?^ {4}}$/m.exec(html)?.[0];
  assert.ok(source, 'createReconnect not found');
  const log = { restarts: 0, gaveUp: 0, online: true, pending: [] };
  const timers = {
    setTimeout: (fn, ms) => { const t = { fn, ms }; log.pending.push(t); return t; },
    clearTimeout: (t) => { log.pending = log.pending.filter((p) => p !== t); },
  };
  const create = new Function(`${source}; return createReconnect;`)();
  const reconnect = create(() => log.restarts++, () => log.gaveUp++, () => log.online, timers);
  // Runs the one timer that is waiting and returns how long it was to wait.
  const run = () => {
    assert.equal(log.pending.length, 1, 'expected exactly one timer');
    const [t] = log.pending.splice(0);
    t.fn();
    return t.ms;
  };
  return { reconnect, log, run };
}

test('a dropped stream is retried with growing delays, then given up', () => {
  const { reconnect, log, run } = setup();
  const delays = [];
  for (let i = 0; i < 20 && !log.gaveUp; i++) {
    reconnect.dropped();
    if (log.pending.length) delays.push(run());
  }
  assert.equal(log.gaveUp, 1);
  assert.equal(reconnect.active, false);
  assert.equal(log.restarts, delays.length);
  assert.equal(delays[0], 1000);
  assert.ok(delays.every((d, i) => !i || d >= delays[i - 1]), String(delays));
  const total = delays.reduce((a, b) => a + b, 0);
  assert.ok(total > 60_000 && total < 600_000, `${total} ms`);
});

test('two failure events for one drop make one retry', () => {
  const { reconnect, log, run } = setup();
  reconnect.dropped();
  reconnect.dropped();
  run();
  assert.equal(log.restarts, 1);
});

test('offline it waits for the network and does not use up its tries', () => {
  const { reconnect, log } = setup();
  log.online = false;
  for (let i = 0; i < 30; i++) reconnect.dropped();
  assert.equal(reconnect.active, true);
  assert.deepEqual([log.pending.length, log.restarts, log.gaveUp], [0, 0, 0]);
  log.online = true;
  reconnect.online();
  assert.equal(log.restarts, 1);
});

test('the network coming back does nothing while nothing was dropped', () => {
  const { reconnect, log } = setup();
  reconnect.online();
  assert.equal(log.restarts, 0);
});

test('stopping cancels the retry, and playing again starts the delays over', () => {
  const { reconnect, log, run } = setup();
  reconnect.dropped();
  reconnect.stop();
  assert.deepEqual([log.pending.length, reconnect.active], [0, false]);
  reconnect.dropped();
  run();
  reconnect.dropped();
  assert.equal(run(), 2000);
  reconnect.stop();
  reconnect.dropped();
  assert.equal(run(), 1000);
});

test('a stall is retried only if it lasts', () => {
  const { reconnect, log, run } = setup();
  reconnect.stalled();
  reconnect.stalled();
  reconnect.stop();
  assert.equal(log.pending.length, 0);
  reconnect.stalled();
  assert.ok(run() >= 10_000);
  assert.equal(reconnect.active, true);
  assert.equal(run(), 1000);
  assert.equal(log.restarts, 1);
});

test('the network coming back cuts a stall short', () => {
  const { reconnect, log } = setup();
  reconnect.stalled();
  reconnect.online();
  assert.deepEqual([log.restarts, log.pending.length], [1, 0]);
});
