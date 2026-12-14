import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

function load() {
  const names = ['stationProblem', 'cleanStation', 'mergeStations', 'parseM3U', 'writeM3U'];
  const sources = names.map((name) => {
    const source = new RegExp(`^ {4}function ${name}\\([\\s\\S]*?^ {4}}$`, 'm').exec(html)?.[0];
    assert.ok(source, `${name} not found`);
    return source;
  });
  return new Function(`${sources.join('\n')}; return { ${names.join(', ')} };`)();
}

const fixture = '﻿' + [
  '#EXTM3U',
  '#EXTINF:-1 tvg-chno="101" group-title="News, talk" tvg-logo="https://img.example/a.png" radio=false provider="x",Hidden TV',
  'https://a.example/tv.m3u8',
  '#EXTINF:-1 radio="FALSE",Hidden too',
  'https://b.example/tv.m3u8',
  '#EXTINF:-1 group-title="اخبار" tvg-logo="https://img.example/c.png" radio=true provider-countries="IR",رادیو یک',
  '#EXTVLCOPT:http-referrer=https://c.example/',
  '',
  'https://c.example/live.m3u8',
  '#EXTINF:-1 tvg-logo="http://img.example/d.png",Plain, with a comma',
  'https://d.example/s',
].join('\r\n');

test('entries marked radio=false are left out, the rest keep cover and category', () => {
  const { parseM3U, mergeStations } = load();
  const { stations } = mergeStations([], parseM3U(fixture).stations);
  assert.deepEqual(stations.map((s) => [s.title, s.url, s.group, s.logo]), [
    ['رادیو یک', 'https://c.example/live.m3u8', 'اخبار', 'https://img.example/c.png'],
    ['Plain, with a comma', 'https://d.example/s', undefined, undefined],
  ]);
});

test('an export comes back with covers, categories and favorites', () => {
  const { parseM3U, writeM3U, mergeStations } = load();
  const stations = [
    { id: 'custom-a', title: 'A, "quoted"', url: 'https://a.example/s', logo: 'https://img.example/a.png', group: 'Say "jazz"' },
    { id: 'custom-b', title: 'B', url: 'https://b.example/s' },
  ];
  const text = writeM3U(stations, ['groovesalad', 'custom-b']);
  assert.match(text, /^#EXTM3U\n/);
  assert.equal(text.match(/radio="true"/g).length, 2);
  const back = parseM3U(text);
  assert.deepEqual(back.favorites, ['groovesalad', 'custom-b']);
  assert.deepEqual(mergeStations([], back.stations).stations, [{ ...stations[0], group: "Say 'jazz'" }, stations[1]]);
});

test('a second import fills in a missing cover without duplicating', () => {
  const { mergeStations } = load();
  const saved = [{ id: 'custom-a', title: 'Mine', url: 'https://a.example/s' }];
  const { stations } = mergeStations(saved, [{ title: 'Theirs', url: 'https://a.example/s', logo: 'https://img.example/a.png', group: 'g' }]);
  assert.deepEqual(stations, [{ ...saved[0], logo: 'https://img.example/a.png', group: 'g' }]);
});

test('a stream segment playlist is not a list of stations', () => {
  const { parseM3U } = load();
  assert.equal(parseM3U('#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nhttps://a.example/1.ts').stations.length, 0);
});
