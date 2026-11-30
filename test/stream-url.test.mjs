import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The app is one HTML file, so the function under test is cut out of it and run.
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const source = /^ {4}(?:const NO_AAC64\b.*\n\s*)?function getStreamUrl\([\s\S]*?^ {4}}$/m.exec(html)?.[0];
assert.ok(source, 'getStreamUrl not found in public/index.html');
const getStreamUrl = new Function(`${source}; return getStreamUrl;`)();

test('a station gets the selected quality', () => {
  assert.equal(getStreamUrl('groovesalad', '64-aac'), 'https://ice1.somafm.com/groovesalad-64-aac');
  assert.equal(getStreamUrl('groovesalad', '128-mp3'), 'https://ice1.somafm.com/groovesalad-128-mp3');
});

test('reggae has no 64k AAC stream, so it plays the MP3 one', () => {
  assert.equal(getStreamUrl('reggae', '64-aac'), 'https://ice1.somafm.com/reggae-128-mp3');
});
