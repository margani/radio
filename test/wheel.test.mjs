import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

function listen() {
  const source = /^ {4}function onWheel\([\s\S]*?^ {4}}$/m.exec(html)?.[0];
  assert.ok(source, 'onWheel not found');
  const steps = [];
  let handler;
  new Function(`${source}; return onWheel;`)()({ addEventListener: (type, fn) => { handler = fn; } }, (step) => steps.push(step));
  const wheel = (deltaY, extra = {}) => {
    let prevented = false;
    handler({ deltaX: 0, deltaY, deltaMode: 0, preventDefault: () => { prevented = true; }, ...extra });
    return prevented;
  };
  return { steps, wheel };
}

test('one notch is one step, up goes up', () => {
  const { steps, wheel } = listen();
  assert.equal(wheel(-100), true);
  wheel(100);
  wheel(-3, { deltaMode: 1 });
  assert.deepEqual(steps, [1, -1, 1]);
});

// A trackpad sends dozens of tiny events for one flick.
test('small events add up to a step', () => {
  const { steps, wheel } = listen();
  for (let i = 0; i < 4; i++) wheel(-10);
  assert.deepEqual(steps, []);
  wheel(-10);
  assert.deepEqual(steps, [1]);
});

test('ctrl + wheel stays the browser zoom', () => {
  const { steps, wheel } = listen();
  assert.equal(wheel(-100, { ctrlKey: true }), false);
  assert.deepEqual(steps, []);
});
