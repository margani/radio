// What only a real browser shows: event order, media states, focus, the service worker.
// Run with `npm run smoke`; it needs a Chromium (CHROMIUM=/path to override). Nothing
// leaves the machine: SomaFM's addresses are answered here.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const root = new URL(process.env.PUBLIC_DIR ? `file://${process.env.PUBLIC_DIR}/` : '../public/', import.meta.url);
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
let version = '';
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://x');
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  try {
    let body = await readFile(new URL(name, root));
    if (name === 'index.html') body = body.toString().replace('</body>', `${version}</body>`);
    response.writeHead(200, { 'content-type': types[name.split('.').pop()] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;

// A minute of silence.
function wav(seconds = 60, rate = 8000) {
  const data = Buffer.alloc(seconds * rate, 128);
  const head = Buffer.alloc(44);
  head.write('RIFF'); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate, 28); head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
const audioBody = wav();
const station = (id, title) => ({ id, title, description: `${title} station`, genre: 'ambient', listeners: '10', lastPlaying: `${title} song` });
const CHANNELS = [station('aaa', 'Alpha'), station('bbb', 'Bravo'), station('ccc', 'Charlie'), station('thistle', 'Thistle')];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--autoplay-policy=no-user-gesture-required'] });

// world: what SomaFM answers; a test changes it as it goes.
async function open({ storage = {}, channels = CHANNELS, api = 'ok', apiDelay = 0, stream = 'ok', contextOptions = {} } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', ...contextOptions });
  const world = { channels, api, apiDelay, stream, streams: [], songs: [], songsDown: false, songFetches: 0, failures: 0 };
  await context.route(/somafm\.com/, async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname.startsWith('ice')) {
      world.streams.push(url.pathname.slice(1));
      if (world.failures > 0) { world.failures--; return route.abort(); }
      if (world.stream === 'hang') return;
      if (world.stream === '404') return route.fulfill({ status: 404 });
      return route.fulfill({ body: audioBody, contentType: 'audio/wav' });
    }
    if (url.pathname === '/channels.json') {
      if (world.apiDelay) await new Promise((done) => setTimeout(done, world.apiDelay));
      if (world.api === 'down') return route.abort();
      return route.fulfill({ json: { channels: world.channels }, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.pathname.startsWith('/songs/')) {
      world.songFetches++;
      if (world.songsDown) return route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' } });
      return route.fulfill({ json: { songs: world.songs }, headers: { 'access-control-allow-origin': '*' } });
    }
    return route.fulfill({ status: 404 });
  });
  await context.addInitScript((saved) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  }, storage);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base);
  return { context, page, world, errors };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const listed = (page) => page.waitForFunction(() => Number(document.getElementById('dial').max) >= 3);
const text = (page, id) => page.textContent(`#${id}`);
const label = (page) => page.getAttribute('#play', 'aria-label');
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const LAST = 'somafm_last_v1';
const FAVS = 'somafm_favorites_v1';
const playing = (page) => page.waitForFunction(() => !document.getElementById('audio').paused && document.getElementById('audio').currentTime > 0, null, { timeout: 8000 });

const tests = {
  async 'a click or drag on the dial plays the station under the needle'() {
    for (const act of ['click', 'drag']) {
      const { context, page, world } = await open();
      await listed(page);
      const box = await page.locator('#dial').boundingBox();
      const y = box.y + box.height / 2;
      if (act === 'click') await page.mouse.click(box.x + box.width - 3, y);
      else {
        await page.mouse.move(box.x + 3, y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width - 3, y, { steps: 8 });
        await page.mouse.up();
      }
      await sleep(400);
      assert.equal(await text(page, 'station'), 'Thistle', act);
      assert.deepEqual(world.streams.slice(-1), ['thistle-128-mp3'], act);
      await context.close();
    }
  },
  async 'a touch drag on the dial plays the station under the needle'() {
    const { context, page, world } = await open({ contextOptions: { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } });
    await listed(page);
    const box = await page.locator('#dial').boundingBox();
    const y = box.y + box.height / 2;
    const touch = await context.newCDPSession(page);
    const send = (type, x) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
    await send('touchStart', box.x + 3);
    for (let i = 1; i <= 8; i++) await send('touchMove', box.x + 3 + (box.width - 6) * i / 8);
    await send('touchEnd');
    await sleep(400);
    assert.equal(await text(page, 'station'), 'Thistle');
    assert.deepEqual(world.streams.slice(-1), ['thistle-128-mp3']);
    await context.close();
  },
  async 'Play before the list arrives plays the last station once it does'() {
    const own = JSON.stringify([{ id: 'custom-a', title: 'Mine', url: 'https://ice9.somafm.com/mine' }]);
    for (const storage of [{ [LAST]: 'bbb' }, { [LAST]: 'bbb', somafm_custom_v1: own }]) {
      const { context, page, world } = await open({ storage, apiDelay: 1500 });
      await page.click('#play');
      assert.equal(await label(page), 'Pause');
      await playing(page);
      assert.deepEqual(world.streams, ['bbb-128-mp3']);
      assert.equal(await saved(page, LAST), 'bbb');
      await context.close();
    }
  },
  async 'a server that never answers ends with a message'() {
    const { context, page } = await open({ storage: { [LAST]: 'aaa' }, stream: 'hang' });
    await listed(page);
    await page.clock.install();
    await page.click('#play');
    assert.equal(await label(page), 'Pause', 'while connecting');
    await page.clock.runFor(21000);
    assert.equal(await label(page), 'Play');
    assert.match(await text(page, 'toast'), /Could not start/);
    await context.close();
  },
  async 'a station picked right after a wheel step stays'() {
    const { context, page } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await page.click('#list-btn');
    await page.hover('.window');
    await page.mouse.wheel(0, -100);
    await page.click('[data-act="play"][data-id="thistle"]');
    await sleep(1000);
    assert.equal(await text(page, 'station'), 'Thistle');
    await context.close();
  },
  async 'Play while offline waits for the network'() {
    const { context, page } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await context.setOffline(true);
    await context.unroute(/somafm\.com/);
    await page.click('#play');
    await sleep(800);
    assert.equal(await label(page), 'Pause');
    assert.equal(await text(page, 'track'), 'Waiting for the network…');
    await context.close();
  },
  async 'the last good list is used when the API is down'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'thistle' } });
    await listed(page);
    world.api = 'down';
    await page.reload();
    await listed(page);
    await page.click('#play');
    await playing(page);
    assert.deepEqual(world.streams.slice(-1), ['thistle-128-mp3']);
    await context.close();
  },
  async 'with no list at all, Play does not switch stations and import keeps favorites'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'thistle' }, api: 'down' });
    await page.waitForFunction(() => !document.getElementById('offline').hidden);
    await page.click('#play');
    await sleep(500);
    assert.equal(await saved(page, LAST), 'thistle');
    assert.deepEqual(world.streams.filter((s) => !s.startsWith('thistle')), []);
    await page.click('#list-btn');
    await page.setInputFiles('#import-file', { name: 'a.m3u', mimeType: 'audio/x-mpegurl', buffer: Buffer.from('#EXTM3U\n#RADIO-FAVORITES:thistle,groovesalad,bbb\n') });
    await page.waitForFunction(() => /Imported/.test(document.getElementById('toast').textContent));
    assert.deepEqual(JSON.parse(await saved(page, FAVS)), ['thistle', 'groovesalad', 'bbb']);
    assert.doesNotMatch(await page.textContent('#list'), /Boards of Canada/);
    await context.close();
  },
  async 'a station that leaves the list keeps playing'() {
    const { context, page, world, errors } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await page.click('#play');
    await playing(page);
    world.channels = CHANNELS.slice(1);
    await page.evaluate(() => fetchChannels());
    assert.equal(await text(page, 'station'), 'Alpha');
    await page.selectOption('#quality', '64-aac');
    await sleep(300);
    assert.deepEqual(world.streams.slice(-1), ['aaa-64-aac']);
    assert.deepEqual(errors, []);
    await context.close();
  },
  async 'malformed entries from the API are dropped'() {
    const channels = [...CHANNELS, null, { id: 'x' }, { id: 'y', title: 'Yankee', genre: 5, largeimage: {} }];
    const { context, page, errors } = await open({ channels });
    await listed(page);
    await page.click('#list-btn');
    assert.equal(await page.locator('#list .item').count(), 5);
    assert.deepEqual(errors, []);
    await context.close();
  },
  async 'corrupt saved settings do not stop the page'() {
    for (const prefs of ['{"volume":85,"quality":"x"}', '{"volume":-1}']) {
      const { context, page, errors } = await open({ storage: { somafm_prefs_v1: prefs, [FAVS]: '{broken' } });
      await listed(page);
      assert.deepEqual(errors, [], prefs);
      assert.ok(['128-mp3', '64-aac'].includes(await page.inputValue('#quality')), prefs);
      await context.close();
    }
    const { context, page } = await open({ storage: { somafm_prefs_v1: '{"volume":0.3}', [FAVS]: '{broken' } });
    assert.equal(await page.inputValue('#volume'), '0.3');
    await context.close();
  },
  async 'a held Space toggles once'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await page.evaluate(() => {
      for (let i = 0; i < 6; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: i > 0, bubbles: true }));
    });
    await playing(page);
    assert.equal(await label(page), 'Pause');
    assert.equal(world.streams.length, 1);
    await context.close();
  },
  async 'a playlist with a huge line is read quickly'() {
    const { context, page } = await open();
    const ms = await page.evaluate(() => {
      const start = performance.now();
      parseM3U(`#EXTM3U\n#EXTINF:-1 ${'a'.repeat(100000)},x\nhttps://a.example/s`);
      return performance.now() - start;
    });
    assert.ok(ms < 500, `${ms} ms`);
    await context.close();
  },
  async 'a failed save is said'() {
    const { context, page } = await open();
    await listed(page);
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
    await page.keyboard.press('/');
    await page.click('[data-act="fav"][data-id="aaa"]');
    await sleep(100);
    assert.match(await text(page, 'toast'), /could not be saved/i);
    await context.close();
  },
  async 'focus stays in the list, and Escape in search returns to its button'() {
    const { context, page } = await open({ storage: { [FAVS]: '["aaa","bbb","ccc"]' } });
    await listed(page);
    await page.click('#list-btn');
    await page.click('#tab-fav');
    const focused = () => page.evaluate(() => `${document.activeElement.dataset.act} ${document.activeElement.dataset.id} ${document.activeElement.id}`.trim());
    await page.focus('[data-act="up"][data-id="bbb"]');
    await page.keyboard.press('Enter');
    assert.equal(await focused(), 'down bbb');
    await page.focus('[data-act="fav"][data-id="aaa"]');
    await page.keyboard.press('Enter');
    assert.equal(await focused(), 'play ccc');
    await page.focus('#search');
    await page.keyboard.press('Escape');
    assert.match(await focused(), /list-btn/);
    await context.close();
  },
  async 'Teal secondary text is readable'() {
    const { context, page } = await open({ storage: { somafm_theme_v1: 'teal' } });
    const ratio = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const light = (name) => {
        const [r, g, b] = style.getPropertyValue(name).trim().match(/\w\w/g).map((h) => parseInt(h, 16) / 255)
          .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return (light('--ink-2') + 0.05) / (light('--case') + 0.05);
    });
    assert.ok(ratio >= 4.5, String(ratio));
    await context.close();
  },
  async 'a saved list without the last station does not switch it'() {
    const list = JSON.stringify(CHANNELS.slice(1));
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa', somafm_list_v1: list }, apiDelay: 1500, channels: CHANNELS });
    await page.click('#play');
    await playing(page);
    assert.deepEqual(world.streams, ['aaa-128-mp3']);
    assert.equal(await saved(page, LAST), 'aaa');
    await context.close();
  },
  async 'a swipe that scrolls the page from the dial keeps the station'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' }, contextOptions: { hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } } });
    await listed(page);
    await page.click('#list-btn');
    await page.evaluate(() => scrollTo(0, 0));
    const box = await page.locator('#dial').boundingBox();
    const touch = await context.newCDPSession(page);
    const x = box.x + box.width - 5;
    const y = box.y + box.height / 2;
    const send = (type, to) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: to === undefined ? [] : [{ x, y: to }] });
    await send('touchStart', y);
    for (let i = 1; i <= 10; i++) await send('touchMove', Math.max(1, y - i * 15));
    await send('touchEnd');
    await sleep(600);
    assert.ok(await page.evaluate(() => scrollY) > 0, 'the page scrolled');
    assert.equal(await text(page, 'station'), 'Alpha');
    assert.deepEqual(world.streams, []);
    await context.close();
  },
  async 'the song line does not freeze when paused or when the song list fails'() {
    for (const how of ['paused', 'failed']) {
      const { context, page, world } = await open({ storage: { [LAST]: 'aaa' } });
      await listed(page);
      world.songs = [{ title: 'Old', artist: 'A' }];
      await page.click('#play');
      await page.waitForFunction(() => document.getElementById('track').textContent === 'A - Old');
      world.channels = [{ ...CHANNELS[0], lastPlaying: 'Newer' }, ...CHANNELS.slice(1)];
      if (how === 'paused') await page.click('#play');
      else world.songsDown = true;
      await page.evaluate(async () => { await fetchChannels(); await followSong(); });
      assert.equal(await text(page, 'track'), 'Newer', how);
      await context.close();
    }
  },
  async 'a station changed while the list is loading is kept'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    world.apiDelay = 800;
    world.channels = [CHANNELS[0], ...CHANNELS.slice(2)];
    const fetched = page.evaluate(() => fetchChannels());
    await sleep(100);
    await page.click('#next');
    await fetched;
    assert.equal(await text(page, 'station'), 'Bravo');
    assert.equal(await page.evaluate(() => state.soma.filter((c) => c.id === 'aaa').length), 1);
    await context.close();
  },
  async 'a station that never played gets only a few tries after being offline'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' }, stream: '404' });
    await listed(page);
    await context.setOffline(true);
    await page.click('#play');
    await context.setOffline(false);
    await sleep(8000);
    assert.equal(await label(page), 'Play');
    assert.equal(world.streams.length, 3);
    assert.match(await text(page, 'track'), /Alpha/);
    await context.close();
  },
  async 'losing the network while connecting is not blamed on the station'() {
    const { context, page } = await open({ storage: { [LAST]: 'aaa' }, stream: 'hang' });
    await listed(page);
    await page.clock.install();
    await page.click('#play');
    await context.setOffline(true);
    await page.clock.runFor(21000);
    assert.equal(await text(page, 'track'), 'Waiting for the network…');
    assert.doesNotMatch(await text(page, 'toast'), /Could not/);
    await context.close();
  },
  async 'the sleep timer ends when the radio stops by itself'() {
    const { context, page } = await open({ storage: { [LAST]: 'aaa' }, stream: '404' });
    await listed(page);
    await page.click('#sleep');
    await page.click('#play');
    await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-label') === 'Play');
    assert.equal(await text(page, 'sleep-left'), '');
    await context.close();
  },
  async 'a quality change while waiting for the list is harmless'() {
    const { context, page, errors } = await open({ storage: { [LAST]: 'aaa' }, apiDelay: 1000 });
    await page.click('#play');
    await page.selectOption('#quality', '64-aac');
    await playing(page);
    assert.deepEqual(errors, []);
    await context.close();
  },
  async 'the songs dialog stays on a click inside and tells that it copied'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' }, contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] } });
    await listed(page);
    world.songs = [{ title: 'Old', artist: 'A' }];
    await page.click('#history-btn');
    await page.click('#songs-list button');
    await page.waitForFunction(() => /Copied/.test(document.getElementById('songs-said').textContent), null, { timeout: 2000 });
    const box = await page.locator('#songs').boundingBox();
    await page.mouse.click(box.x + 5, box.y + 5);
    assert.equal(await page.evaluate(() => document.getElementById('songs').open), true, 'padding');
    await page.mouse.click(2, 2);
    assert.equal(await page.evaluate(() => document.getElementById('songs').open), false, 'outside');
    await context.close();
  },
  async 'a saved volume of null is not silence'() {
    const { context, page } = await open({ storage: { somafm_prefs_v1: '{"volume":null}' } });
    assert.equal(await page.inputValue('#volume'), '0.85');
    await context.close();
  },
  async 'one failed request as the network returns does not end it'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await context.setOffline(true);
    await page.click('#play');
    world.failures = 1;
    await context.setOffline(false);
    await playing(page);
    assert.equal(world.streams.length, 2);
    await context.close();
  },
  async 'a refused start keeps the sleep timer'() {
    const { context, page } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await page.evaluate(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
    await page.click('#sleep');
    await page.click('#play');
    await sleep(300);
    assert.equal(await text(page, 'sleep-left'), '15m');
    await context.close();
  },
  async 'a swipe with no station chosen leaves no name on the display'() {
    const { context, page } = await open({ contextOptions: { hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } } });
    await listed(page);
    await page.click('#list-btn');
    await page.evaluate(() => scrollTo(0, 0));
    const box = await page.locator('#dial').boundingBox();
    const touch = await context.newCDPSession(page);
    const x = box.x + box.width - 5;
    const y = box.y + box.height / 2;
    const send = (type, to) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: to === undefined ? [] : [{ x, y: to }] });
    await send('touchStart', y);
    for (let i = 1; i <= 10; i++) await send('touchMove', Math.max(1, y - i * 15));
    await send('touchEnd');
    await sleep(600);
    assert.equal(await text(page, 'station'), 'SomaFM');
    await context.close();
  },
  async 'the open song list failing does not freeze the song line'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    world.songs = [{ title: 'Old', artist: 'A' }];
    await page.click('#play');
    await page.waitForFunction(() => document.getElementById('track').textContent === 'A - Old');
    await page.click('#history-btn');
    await page.locator('#songs-list button').waitFor();
    world.songsDown = true;
    await page.evaluate(() => loadSongs());
    assert.equal(await text(page, 'track'), 'Alpha song');
    await context.close();
  },
  async 'a quality change while offline does not make a bad station retry for long'() {
    const { context, page, world } = await open({ storage: { [LAST]: 'aaa' } });
    await listed(page);
    await context.setOffline(true);
    await page.click('#play');
    await page.selectOption('#quality', { index: 1 });
    world.failures = 100;
    await context.setOffline(false);
    await sleep(12000);
    assert.equal(await label(page), 'Play');
    await context.close();
  },
  async 'offline shows the page as last loaded online'() {
    const context = await browser.newContext();
    await context.route(/somafm\.com/, (route) => route.abort());
    const page = await context.newPage();
    version = '<!--v1-->';
    await page.goto(base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.goto(`${base}?a=1`);
    version = '<!--v2-->';
    await page.goto(base);
    await sleep(500);
    server.closeAllConnections();
    await context.setOffline(true);
    await page.goto(base);
    assert.match(await page.content(), /<!--v2-->/);
    version = '';
    await context.close();
  },
};

let failed = 0, ran = 0;
for (const [name, test] of Object.entries(tests)) {
  if (process.argv[2] && !name.includes(process.argv[2])) continue;
  ran++;
  try {
    await test();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}\n     ${error.message.split('\n').slice(0, 3).join(' | ')}`);
  }
}
console.log(`${ran - failed} passed, ${failed} failed`);
await browser.close();
server.close();
process.exit(failed || !ran ? 1 : 0);
