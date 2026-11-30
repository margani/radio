# radio

A single-page web player for [SomaFM](https://somafm.com/) stations, served at
https://radio.whosane.dev.

This is an **unofficial** client. It is not affiliated with or endorsed by
SomaFM. The streams, station names and artwork belong to SomaFM, which is
listener supported: if you enjoy it, [support them](https://somafm.com/support/).

## Features

- All stations from the SomaFM channel list, with search and genre filters
- Favorites, kept in the browser, with JSON export and import
- 128k MP3 or 64k AAC streams

## Development

The whole app is `public/index.html`; there is no build step.

```sh
npm install
npm test
npm run dev
```

Open the dev server as http://127.0.0.1:8787, not `localhost`: SomaFM answers
403 to a `localhost` referrer. It does the same to headless browsers
(`HeadlessChrome` user agent), so an automated check needs a normal user agent.

## Deploy

A push to `main` is built and deployed by Cloudflare Workers Builds.
