import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

function without(...args) {
  const source = /^ {4}function withoutStations\([\s\S]*?^ {4}}$/m.exec(html)?.[0];
  assert.ok(source, 'withoutStations not found');
  return new Function(`${source}; return withoutStations;`)()(...args);
}

test('deleting stations takes their favorites with them and nothing else', () => {
  const custom = [{ id: 'custom-a' }, { id: 'custom-b' }, { id: 'custom-c' }];
  const result = without(custom, ['groovesalad', 'custom-a', 'custom-b'], ['custom-a', 'custom-c', 'groovesalad']);
  assert.deepEqual(result.custom, [{ id: 'custom-b' }]);
  // groovesalad is not an own station, so naming it must not unstar it.
  assert.deepEqual(result.favorites, ['groovesalad', 'custom-b']);
  assert.equal(result.removed, 2);
});
