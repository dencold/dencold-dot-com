# Radio dial homepage: design

**Date:** 2026-12-29
**Status:** approved in brainstorming, awaiting spec review
**Scope:** the homepage (`/`) only. Writing, Topics, About and every other page keep the Sarking/Almanac template unchanged.

## Goal

Replace the template homepage with a bespoke router page styled as a radio tuner. Three stations on the dial lead to Writing, Topics and About. A hidden band past the main scale holds about five real internet radio streams curated by Dennis. Function comes first: the stations are ordinary links that work immediately, and the playable dial is a layer on top that never stands between a visitor and navigation.

## Decisions

| Area | Decision |
|---|---|
| Concept | Radio dial, drawn flat and graphic (a printed frequency chart that moves), not skeuomorphic |
| Interaction | Links first; a playable dial on top |
| Main stations | Three: Writing, Topics, About |
| Easter egg | A hidden band of curated live streams (about 5, at most 8) |
| Audio start | Find a station, then press ▶; never autoplay |
| Page content | Call sign, tagline, dial, "now playing" readout, one footer line |
| Implementation | One Astro page plus a small vanilla TypeScript script; no new dependencies, no UI framework, no canvas for the main UI |
| Look | Existing Almanac tokens (`src/styles/tokens.css`), light and dark |

## 1. Files

| File | Change |
|---|---|
| `src/pages/index.astro` | New. The homepage. |
| `src/content/pages/index.md` | Deleted. |
| `src/pages/[...slug].astro` | No longer produces `/` (follows from deleting `index.md`; confirm no other entry maps to `/`). |
| `src/layouts/Base.astro` | New `bare` prop: keeps `<head>` (meta, share image, canonical, font preloads, `Scripts`) and theme setup; skips `Header`, `Footer` and page chrome. Default `false`, so every other page is unaffected. |
| `src/components/radio/Dial.astro` | New. Scale, ticks, frequency labels, station links, needle (slider), static layer. |
| `src/components/radio/Readout.astro` | New. "Now playing" line and the hidden-station player controls. |
| `src/components/radio/radio.ts` | New. DOM wiring: pointer, keyboard, wheel, link hover/focus, readout updates, audio. |
| `src/components/radio/tuning.ts` | New. DOM-free logic: frequency ↔ position, nearest station, signal strength, snapping, key steps, hidden-band frequency assignment. |
| `src/components/radio/stations.ts` | New. Loads and validates `stations.json` at build time. |
| `src/data/stations.json` | New. Dennis's curated stream list. |
| `scripts/test/tuning.test.mjs`, `scripts/test/stations.test.mjs` | New unit tests. |

## 2. Page structure and layout

Centred on one screen; no scrolling on desktop. Top to bottom:

1. **Call sign.** "dencold" large in Fraunces, a small Martian Mono label beside it (`KDEN · BERKELEY, CA`), and a one-line tagline.
2. **Dial.** A wide horizontal band: tick marks, frequency numbers in Martian Mono, the three stations as labelled links at fixed points, and a thin accent-purple needle. A faint `88 ··· 108` range hints that the scale continues past the labelled stations.
3. **Readout.** One line under the dial, e.g. `NOW TUNED · 88.1 WRITING — "Migrating to AWS Container Registry"`.
4. **Footer line.** Archive · Search · RSS · Resume in small muted text, plus `ThemeToggle`.

The markup is semantic: the stations are a `<nav>` of `<a>` elements; the needle is an element with `role="slider"`.

**Readout content per main station** (computed at build time):
- Writing: title of the latest post.
- Topics: the top few tags.
- About: the about page's one-liner ("Software engineer, ski patroller, bike rider and college radio DJ.").

**Mobile.** The dial stays horizontal at full width. Station links remain tap targets of at least 44×44 px. The hidden band is reached by dragging or swiping the needle to the right end of the scale. If labels crowd at narrow widths, they alternate above and below the scale instead of shrinking.

**Look.** Almanac tokens only: paper ground, ink text, accent needle, hairline ticks. No bevels, gradients, knobs, wood or chrome.

## 3. Interaction model

**Scale.** 88.0–108.0 MHz. Main stations at 88.1 (Writing), 94.7 (Topics), 101.3 (About). 103.0–108.0 is the hidden band: unlabelled ticks, slightly faded.

**Layer 1: links (always on).**
- Hover or focus on a station link glides the needle to it and updates the readout.
- Click or tap on a link navigates immediately.
- Without JS the links still work; only the needle movement is lost.

**Layer 2: tuner (playable).** The needle is a `role="slider"` with `aria-valuemin="88"`, `aria-valuemax="108"`, `aria-valuenow`, and `aria-valuetext` (e.g. "94.7, Topics" or "96.2, static").
- Pointer: drag the needle, or press anywhere on the scale to jump there and continue dragging. Uses pointer events with `setPointerCapture`.
- Keyboard: ←/→ ±0.1 MHz; PageUp/PageDown to the next/previous station (hidden stations included); Home/End to 88.0/108.0; Enter opens the tuned main station.
- Wheel/trackpad over the dial tunes finely and calls `preventDefault` only over the dial.

**Signal and snapping.**
- Each station has a capture radius of ±0.4 MHz. Signal strength is derived from distance to the nearest station.
- Between stations, a visual static overlay fades in with distance; the readout shows `· · · static · · ·`.
- On release inside a capture radius, the needle eases to the exact frequency with a small visual "lock" tick, and the static fades out. On release outside every radius, the needle stays put.
- Tuning to a main station with the dial never navigates. The station's link is highlighted and the readout shows the "now playing" line plus `↵ / tap to go`. Navigation always needs an explicit Enter, click or tap.

**Motion and accessibility.**
- `prefers-reduced-motion: reduce`: the needle jumps instead of gliding; the static is a still texture.
- The readout is `aria-live="polite"` and updates only when the needle settles, not on every drag frame.

## 4. Hidden band and audio

**`src/data/stations.json`** is an ordered array:

```json
[
  {
    "name": "KALX 90.7",
    "stream": "https://…",
    "site": "https://kalx.berkeley.edu",
    "place": "Berkeley, CA",
    "note": "Where I learned to love dead air."
  }
]
```

- Frequencies are assigned by order, spaced evenly across the hidden band (roughly 1 MHz apart for five stations). Reordering the list reorders the band.
- Build-time validation in `stations.ts` fails the build with a clear message if: the list has fewer than 1 or more than 8 entries; any field is missing or empty; `stream` or `site` is not `https://`.
- Before shipping, each of Dennis's streams is checked by hand to confirm it plays over HTTPS in a browser.

**Playback.** One shared `<audio preload="none">` element. States:

1. **Found:** readout shows name, place, note, a link to `site` (↗) and a **▶ Tune in** button.
2. **Connecting:** button reads `tuning in…` with a small pulse.
3. **Playing:** button becomes **■ Stop**; the needle gets a soft "on air" glow; an `ON AIR` mark appears beside the call sign.
4. **Off the air:** on an `error` event, or no `playing` event within ~10 s of pressing ▶, the readout shows `off the air right now — listen at <site> ↗` and playback resets to Found.

**Rules.**
- No sound without a press of ▶. No autoplay, no audio static, no sound effects.
- Tuning off a playing station stops playback and unloads the stream (`removeAttribute("src")` + `load()`). Tuning back shows ▶ again; nothing resumes on its own.
- No request is made to any station until ▶ is pressed.
- While playing, set Media Session metadata (title = station name, artist = place).
- Out: volume control, live track metadata.

## 5. Integration

- **Way back home:** the header wordmark already links to `/` on every other page (`src/components/Header.astro`); no change needed.
- **Agent-readable output:** after building, confirm `dist/llms.txt` and `dist/sitemap.xml` still include `/` with a sensible description. If the Galley visibility integration finds pages only through content collections, provide the homepage to it explicitly (exact mechanism decided during implementation, after reading `src/galley/visibility/`).
- **Meta:** title "dencold" (bare), the description from the old `index.md` ("Dennis Coldwell's blog. Notes on software, tools and the things I learn building them."), default share image.
- **Theme:** the existing `ThemeToggle`, so the choice persists across pages.

## 6. Failure handling

- **No JS:** static dial, three working links, no hidden band.
- **Stream failure:** the Off the air state; no console errors, no retry loops.
- **Mixed input and resizing:** positions come from the scale's current bounding box on each pointer event; nothing is cached across resizes.

## 7. Testing

- **Unit (`node --test`, `scripts/test/*.test.mjs`):**
  - `tuning.ts`: frequency ↔ position round trip and clamping; nearest station; signal strength at the centre, the edge of the radius and outside it; snap inside/outside the radius; arrow, PageUp/PageDown, Home/End steps; hidden-band frequency assignment for 1, 5 and 8 stations.
  - `stations.ts`: accepts a valid list; rejects `http://`, missing fields, 0 and 9 entries.
- **`npm run check` passes:** contrast (including the readout, faded hidden ticks and `ON AIR` mark in both themes), `astro check`, build, links, redirects.
- **Browser, by hand:** desktop and phone widths, light and dark. Drag, keyboard, wheel, link hover/focus, every stream playing and stopping, a deliberately broken stream URL showing Off the air, reduced motion, a VoiceOver pass over the slider and readout, and JS disabled.

## Out of scope

Sound effects, volume control, live song metadata, remembering the last frequency between visits, analytics on hidden-band discoveries, and any change to pages other than `/`.

## Open item

Dennis supplies the station list (name, HTTPS stream URL, site, place, note for each). Implementation can start with placeholder entries; the final list must pass validation and the browser check before shipping.
