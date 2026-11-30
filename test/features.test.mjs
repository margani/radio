import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

// Same approach as the other tests: cut the functions out of the page and run them.
function load(...names) {
  const sources = names.map((name) => {
    const source = new RegExp(`^ {4}function ${name}\\([\\s\\S]*?^ {4}}$`, 'm').exec(html)?.[0];
    assert.ok(source, `${name} not found`);
    return source;
  });
  return new Function(`${sources.join('\n')}; return { ${names.join(', ')} };`)();
}

// Most stations outside SomaFM send no CORS headers; with this attribute they never play.
test('the audio element does not demand CORS', () => {
  const audio = /<audio\b[^>]*>/.exec(html)[0];
  assert.doesNotMatch(audio, /crossorigin/);
});

test('only a named https stream is accepted as a station', () => {
  const { stationProblem } = load('stationProblem');
  assert.equal(stationProblem('Mine', 'https://example.com/live.mp3'), '');
  assert.equal(stationProblem('Mine', 'https://example.com/hls.m3u8'), '');
  assert.match(stationProblem('', 'https://example.com/live'), /name/i);
  assert.match(stationProblem('Mine', 'http://example.com/live'), /https/);
  assert.match(stationProblem('Mine', 'javascript:alert(1)'), /https/);
  assert.match(stationProblem('Mine', 'example'), /address/);
  assert.match(stationProblem('Mine', `https://example.com/${'a'.repeat(2000)}`), /long/);
  assert.match(stationProblem('Mine', 'https://user:pw@example.com/live'), /password/);
  assert.match(stationProblem('Mine', 'https://example.com/list.PLS'), /Playlist/);
  assert.match(stationProblem('Mine', 'https://example.com/list.m3u?x=1'), /Playlist/);
});

test('imported stations are cleaned, not duplicated, and favorites can follow them', () => {
  const { mergeStations } = load('stationProblem', 'cleanStation', 'mergeStations');
  const saved = [{ id: 'custom-a', title: 'A', url: 'https://a.example/s' }];
  const { stations, ids } = mergeStations(saved, [
    { id: 'custom-other', title: 'A again', url: 'https://a.example/s' },
    { id: 'custom-a', title: 'B', url: 'https://b.example/s' },
    { id: '"><img>', title: 'C', url: 'https://c.example/s', extra: 1 },
    { id: 'custom-d', title: 'D', url: 'http://d.example/s' },
    null,
  ]);
  assert.deepEqual(stations.map((s) => s.title), ['A', 'B', 'C']);
  assert.equal(new Set(stations.map((s) => s.id)).size, 3);
  assert.ok(stations.every((s) => /^custom-[a-z0-9]+$/.test(s.id)));
  assert.deepEqual(Object.keys(stations[2]), ['id', 'title', 'url']);
  assert.equal(ids.get('custom-other'), 'custom-a');
  assert.equal(ids.get('custom-a'), stations[1].id);
  assert.deepEqual(mergeStations(saved, 'nonsense').stations, saved);
});

test('local files play in order, or shuffled with every file once', () => {
  const { playOrder } = load('playOrder');
  assert.deepEqual(playOrder(4, false), [0, 1, 2, 3]);
  const shuffled = playOrder(4, true, () => 0);
  assert.notDeepEqual(shuffled, [0, 1, 2, 3]);
  assert.deepEqual([...shuffled].sort(), [0, 1, 2, 3]);
});

test('tuning static follows volume and mute and stays quieter than the music', () => {
  const { staticLevel } = load('staticLevel');
  assert.equal(staticLevel(0.8, true), 0);
  assert.equal(staticLevel(0, false), 0);
  assert.ok(staticLevel(1, false) > 0 && staticLevel(1, false) <= 0.25);
  assert.ok(staticLevel(0.5, false) < staticLevel(1, false));
});

// Crossing the bottom of a knob jumps from 180 to -180; without this it spins a full turn back.
test('turning a knob takes the short way round', () => {
  const { angleDelta } = load('angleDelta');
  assert.equal(angleDelta(10, 30), 20);
  assert.equal(angleDelta(170, -170), 20);
  assert.equal(angleDelta(-170, 170), -20);
});
