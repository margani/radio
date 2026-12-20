# radio

Static single-page SomaFM player (PWA). The app is `public/index.html`; no build
step and no Worker code. A new file the page needs offline goes in `SHELL` in
`public/sw.js`. Public repository: no account ids or private data.

- `npm test`, then look at the page at 1280 px and 390 px (`npm run dev`).
- Deploy: push to `main`; Cloudflare Workers Builds runs `npm test` and
  `npx wrangler deploy`. Never deploy by hand. No GitHub Actions.
- Address: https://radio.whosane.dev (public, no Access).
- Issue, branch, PR for every change.

## Lessons

- 2026-11-30: SomaFM returns 403 to a `HeadlessChrome` user agent (API and
  streams). Set a normal user agent in Playwright before calling playback broken.
  It also returns 403 to a `localhost` Referer: use http://127.0.0.1:8787.
- 2026-12-20: whether the radio should be on is its own flag (`wanted`), never
  guessed from `audio.paused` or the events: a stream error that arrives after a
  Pause restarted the radio by itself. Test stream handling in a real browser
  against a local server that stalls, drops and returns 404.
