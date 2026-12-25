import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const source = /^ {4}function parseSongs\([\s\S]*?^ {4}}$/m.exec(html)?.[0];

test('a song list keeps only text fields and entries with a title', () => {
  assert.ok(source, 'parseSongs not found');
  const parse = new Function(`${source}; return parseSongs;`)();
  assert.deepEqual(parse({ songs: [
    { title: ' Roygbiv ', artist: 'Boards of Canada', album: { x: 1 }, date: '1798189435' },
    { title: '', artist: 'nobody' },
    null,
    { title: 'Untimed' },
  ] }), [
    { title: 'Roygbiv', artist: 'Boards of Canada', album: '', date: 1798189435 },
    { title: 'Untimed', artist: '', album: '', date: 0 },
  ]);
  for (const bad of [null, {}, { songs: 'no' }]) assert.deepEqual(parse(bad), []);
  assert.equal(parse({ songs: Array(50).fill({ title: 'x' }) }).length, 20);
});
