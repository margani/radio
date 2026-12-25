# radio

A single-page web player for [SomaFM](https://somafm.com/) stations, served at
https://radio.whosane.dev.

This is an **unofficial** client. It is not affiliated with or endorsed by
SomaFM. The streams, station names and artwork belong to SomaFM, which is
listener supported: if you enjoy it, [support them](https://somafm.com/support/).

## Features

- A small radio in the middle of the page: tuning dial, previous/next, volume
- In full screen, and on screens 1600 px or wider (a TV), the radio grows to fill them
- Recently played songs of the SomaFM station that is on, each one copyable
- Sleep timer: 15, 30, 60 or 90 minutes, fading out at the end
- Themes: Auto, Ivory, Graphite, Walnut, Teal, and Vintage with analog tuning and volume knobs
- Installable (PWA); media keys and lock screen controls. Streams need a connection
- All stations from the SomaFM channel list, with search and genre filters
- Favorites, kept in the browser
- Your own stations: a name and an `https` stream address (not a `.pls`/`.m3u`
  playlist), kept in the browser
- Delete all your stations shown in the list at once; search or pick a category
  first to delete only those
- Your own audio files as a station, in order or shuffled. Nothing is uploaded;
  pick them again after a reload
- Export and import as an M3U playlist: your own stations with cover
  (`tvg-logo`) and category (`group-title`), and your favorites. Entries marked
  `radio=false` (TV) are not imported. Older JSON backups still import
- `.m3u8` (HLS) stations play where the browser can play HLS itself (checked in
  Chrome)
- Radio static while you turn the dial
- Mouse wheel over the display changes the station, over the volume control or a
  knob changes that
- Keyboard shortcuts (below)
- A "New version" bar with a Reload button after a deploy
- A stream that drops or stalls is reconnected by itself; offline, it waits for
  the network
- 128k MP3 or 64k AAC streams

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Space` | Play or pause |
| `M` | Mute |
| `Up` `=` `+` / `Down` `-` | Volume up / down |
| `Left` `PgUp` `P` `,` `<` | Previous station |
| `Right` `PgDn` `N` `.` `>` | Next station |
| `Home` / `End` | First / last station on the dial |
| `1`-`9` / `0` | A favorite by its place / the last one |
| `B` | Add or remove the station as a favorite |
| `/` | Search the stations |
| `Ins` | Add a station |
| `H` | Recently played songs |
| `S` | Sleep timer: off, 15, 30, 60, 90 minutes |
| `F` | Full screen |
| `?` | This list, in the app (also `Keys` under the station list) |

Keys held with `Ctrl`, `Cmd` or `Alt` are left to the browser. While the focus
is in the station list, `Up`, `Down`, `PgUp`, `PgDn`, `Home` and `End` scroll it.

## Development

The app is `public/index.html`, with `sw.js`, the manifest, icons and the
Comfortaa font (SIL OFL, `public/fonts/OFL.txt`) beside it; there is no
build step.

```sh
npm install
npm test
npm run smoke   # the page in a real Chromium, with SomaFM answered locally
npm run dev
```

Open the dev server as http://127.0.0.1:8787, not `localhost`: SomaFM answers
403 to a `localhost` referrer. It does the same to headless browsers
(`HeadlessChrome` user agent), so an automated check needs a normal user agent.

## Deploy

A push to `main` is built and deployed by Cloudflare Workers Builds.
