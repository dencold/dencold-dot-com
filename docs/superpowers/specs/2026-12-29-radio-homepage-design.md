# Radio dial homepage: design

**Date:** 2026-12-29 (revised the same day after the mockups)
**Status:** approved in brainstorming and from the "Hi-fi tuner" mockup
**Mockup:** https://claude.ai/artifact/CxidgR6SyXvUjua72ytnmS (the "Hi-fi tuner" row; the "Flat" row is the superseded first take)
**Revised 2026-12-30:** station presets and the plum chassis, from https://claude.ai/artifact/K7TZgSQU6FoUFh9gohTfba (option 3, colour C). The names under the rail read as part of the scale, not as navigation, so the three sections became preset keys.
**Scope:** the homepage (`/`) only. Writing, Topics, About and every other page keep the Sarking/Almanac template unchanged.

## Goal

Replace the template homepage with a bespoke router page built around the dial window of a 1970s hi-fi receiver: a black glass panel with a blue-lit FM scale, a warm glowing pointer and amber indicator lamps. Three stations on the dial lead to Writing, Topics and About. Five or so real internet radio streams, curated by Dennis, hide on the dial as small unlabelled marks. Function comes first: the stations are ordinary links that work immediately, and tuning is a layer on top that never stands between a visitor and navigation.

## Decisions

| Area | Decision |
|---|---|
| Concept | The dial section of a 1970s hi-fi receiver: glowing FM scale, pointer, indicator lamps. No meters, tuning wheel or hardware buttons; no real brand's name or badge |
| Theme | Dark only, on this page. Every other page keeps light/dark as now |
| Interaction | Links first; a tunable dial on top (drag, keys) |
| Main stations | 89.3 Writing, 96.5 Topics, 103.7 About, as three station preset keys on the chassis, each with a numbered marker under the rail |
| Brand colour | The wordmark takes the blog's accent (`--color-accent`, dark value); the chassis is anodised plum; the dial stays blue and the lamps amber |
| Easter egg | Hidden stations at fixed unlabelled frequencies, each marked by a small glowing dot on the rail |
| Audio start | Tune a hidden station, then press the lit lamp; never autoplay |
| Page content | Call sign, tagline, the tuner panel, a readout line, one footer line |
| Implementation | One Astro page plus a small vanilla TypeScript script; no new dependencies, no UI framework, no canvas |
| Type | Existing site fonts. The tuner's numerals, station names and lamps use Instrument Sans at 75% width (its `wdth` axis, already in `@fontsource-variable/instrument-sans`) |

## 1. Files

| File | Change |
|---|---|
| `src/pages/index.astro` | New. The homepage, and the tuner palette. |
| `src/content/pages/index.md` | Deleted. |
| `src/pages/[...slug].astro` | No longer produces `/` (follows from deleting `index.md`). |
| `src/layouts/Base.astro` | New `bare` prop: keeps `<head>` (meta, share image, canonical, font preloads, `Scripts`); skips `Header` and `Footer`. Default `false`. |
| `src/components/radio/Dial.astro` | New. The tuner: the plum chassis holding the glass panel (scale, rail, hidden marks, preset markers, pointer, static layer, lamps) and the station preset keys. |
| `src/components/radio/Readout.astro` | New. "Now tuned" line, hint, station site link, screen-reader announcer. |
| `src/components/radio/radio.ts` | New. DOM wiring: pointer, keyboard, link hover/focus, lamps, readout, audio. |
| `src/components/radio/player.ts` | New. The `<audio>` lifecycle. |
| `src/components/radio/tuning.ts` | New. DOM-free logic: frequency ↔ position, nearest station, signal strength, snapping, key steps, hidden-station frequencies. |
| `src/components/radio/stations.ts` | New. Validates `stations.json` at build time. |
| `src/data/stations.json` | New. Dennis's curated stream list. |
| `scripts/test/tuning.test.mjs`, `scripts/test/stations.test.mjs` | New unit tests. |

## 2. Page structure and look

Centred on one screen on a near-black page; no scrolling on desktop. Top to bottom:

1. **Call sign.** "dencold" large in Fraunces, in the blog's purple accent, a small Martian Mono line `KDEN · BERKELEY, CA`, and the tagline in Source Serif italic.
2. **Tuner.** A plum chassis (brushed, anodised metal) holding a black glass panel with a faint edge and deep inner shadow. The panel holds:
   - **FM label** at the left of the scale.
   - **Numbers** 88 to 108 every 2 MHz (every 4 on narrow screens), condensed and glowing blue.
   - **Rail:** two glowing blue lines with ticks every 0.2 MHz (taller every 1 MHz) between them.
   - **Hidden marks:** a small glowing dot on the rail at each hidden station, pulsing gently; full brightness while tuned.
   - **Preset markers** under the rail, in the row where a receiver prints its AM numbers: a small ringed numeral (1, 2, 3) at each main station's frequency, glowing blue, brighter while that station is tuned or previewed. Decorative (`aria-hidden`).
   - **Pointer:** a vertical warm-white line with an amber glow, from just above the numbers through the rail.
   - **Static:** a faint blue noise over the numbers and rail, fading in between stations.
   - **Lamps** in a row under the dial: `TUNED`, a blank lamp, `MUTING`, a blank lamp, `ON AIR`. Amber outlined text when lit; dark when not. Blank lamps are dropped on narrow screens.

   On the metal below the glass, the **station presets**: a printed plate (`STATION PRESETS`, `KDEN · FM stereo`) and three raised black push-buttons, `WRITING`, `TOPICS`, `ABOUT`, each with an LED strip on top and `1 · 89.3` under the name. They are the page's `<nav>` of real links, labelled by the plate. The tuned key sits pressed in with its LED lit amber; a hovered or previewed key brightens. Desktop: plate on the left, keys on the right. Narrow screens: the plate centred above, the three keys sharing one row.
3. **Readout.** Under the panel, Martian Mono: `NOW TUNED 89.3 Writing — "Understanding npm package upgrades"`, with a hint line under it.
4. **Footer line.** Archive · Search · RSS · Resume in small muted Martian Mono. No theme toggle on this page.

**Readout content per main station** (computed at build time):
- Writing: title of the latest post.
- Topics: the top three tags by post count.
- About: the about page's one-liner ("Software engineer, ski patroller, bike rider and college radio DJ.").

**Palette** (this page only; defined as custom properties on the page root):

| Role | Value |
|---|---|
| Page ground | `#050607` |
| Wordmark | `var(--color-accent)`, the blog's dark accent `oklch(76% 0.12 282)` |
| Chassis top / bottom / edge / plate text | `#26223b` / `#161325` / `#373350` / `#c9c3b6` |
| Preset key top / bottom / edge / pressed edge | `#1c1f24` / `#0f1114` / `#2a2e35` / `#5a4526` |
| Preset name / tuned | `#ece6d8` / `#fff6e6` |
| Panel / edge | `#08090b` / `#1b1e23` |
| Dial glow (numbers, names, ticks) | `#7fc8ff`; halo `#2e8bff`; rail `#5fb4ff` |
| Tuned name / hidden mark | `#e9f6ff` |
| Pointer / its glow | `#fff6e6` / `#ffd08a` |
| Lamp lit / on air / off (border, text) | `#f2a33a` / `#ff5a3c` / `#2a2520`, `#3a332b` |
| Call sign / tagline / muted | `#ece6d8` / `#c9c3b6` / `#9aa3ad` |
| Readout / its muted | `#cfe6f7` / `#8aa0b2` |

Unlit lamps are decorative and `aria-hidden`; every text that carries meaning is at least 4.5:1 on the page ground.

**Mobile.** At 390 px the chassis spans the width with a thinner frame, numbers show every 4 MHz, the blank lamps go, the three preset keys share one row, and every preset and the listen lamp stay at least 44×44 px. At 320 px the frame, lamps and the keys' frequency line shrink further so each stays on one line.

**Height.** On desktop windows up to about 1000 px tall, the page's gaps close up so the footer stays on the first screen.

## 3. Interaction model

**Scale.** 88.0–108.0 MHz. Main stations at 89.3, 96.5, 103.7. Hidden stations take fixed slots, in this order, as many as there are streams: 91.7, 94.1, 99.1, 101.3, 106.3, 92.9, 107.5, 100.1. Every slot is at least 1.0 MHz from a main station.

**Layer 1: links (always on).** Hover or focus on a station preset previews it: the pointer glides there and the readout shows it, then both return to the tuned frequency on leave or blur, while the lamps and the Listen lamp keep following the tuned station. Click or tap navigates immediately. Without JS the links still work.

**Layer 2: tuner.** An invisible slider region over the numbers and rail is the focusable `role="slider"` (`aria-valuemin` 88, `aria-valuemax` 108, `aria-valuenow`, `aria-valuetext` such as "96.5, Topics", "92.0, static" or "91.7, a hidden station"). It never covers the station links.
- Pointer: press anywhere on the dial (outside a link) to jump the pointer there and keep dragging; pointer capture keeps the drag.
- Mouse hover: over the glass, the pointer follows the cursor and the readout shows what it passes (static, a main station, or a hidden station's "you found something" line), while the lamps, the pressed preset and the Listen lamp keep following the tuned station. Leaving the dial returns the pointer and readout to the tuned frequency. Over a main station (inside its capture radius) the cursor becomes a hand, the hint reads "Click to go to Topics", and a mouse click opens that section, as its preset key would; ⌘/Ctrl-click opens a new tab, and a press that moves more than 4 px is a drag and only tunes. Hover never tunes and is never announced; touch and pen move the pointer only by dragging.
- Frequency tag: a small Martian Mono label (`94.1`) rides above the pointer whenever it moves (hover, drag, keys, preset previews), and fades 800 ms after it stops, or at once when the mouse leaves the dial. Decorative (`aria-hidden`); the slider's `aria-valuetext` carries the frequency.
- Keyboard: ←/→ ±0.1 MHz; PageUp/PageDown to the next or previous **main** station, so hidden ones are only found by tuning; Home/End to 88.0/108.0; Enter opens the tuned main station; Enter or Space on a hidden station toggles listening.
- No wheel tuning: there is no wheel on this tuner, and keys plus drag cover it.

**Signal and snapping.**
- Capture radius ±0.4 MHz. Signal strength comes from the distance to the nearest station.
- Static opacity follows `1 − signal`. `TUNED` lights when signal > 0.75; `MUTING` lights when signal is 0.
- On pointer release inside a capture radius, the pointer eases to the exact frequency. Keys don't snap, so stepping off a station works.
- Tuning a main station with the slider never navigates, except a mouse click on it (see Mouse hover); the hint reads `↵ / press preset 1 to go`, with that station's preset number.

**Hints.** Static: "Drag the dial, or use the arrow keys. Some frequencies aren't on the label." Main station: "↵ / press preset N to go". Hidden station: "Press the lit lamp to listen." A hidden station the mouse is only passing over: "Click the dial here to tune in."

**Motion and accessibility.**
- Keyboard focus on the slider draws no box. The dial shows it instead: a soft blue backlight inside the glass edge, a brighter pointer, and the frequency tag held up. Focus that a press on the dial gives the slider shows none of this until a key is used.
- `prefers-reduced-motion: reduce`: no pointer glide, no static animation, no mark pulse, no fade on the frequency tag.
- The announcer (`aria-live="polite"`, visually hidden) gets the readout only when the pointer settles: on pointer release, or 250 ms after the last key.

## 4. Hidden stations and audio

**`src/data/stations.json`** is an ordered array; each entry fills the next hidden slot:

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

Build-time validation fails the build with a clear message if: the list has fewer than 1 or more than 8 entries; any field is missing or empty; `stream` or `site` is not `https://`. Before shipping, each stream is checked by hand.

**The ON AIR lamp is the player.** It is dark everywhere except on a hidden station, where it becomes a real `<button>`:

1. **Found:** amber `▶ LISTEN`; the readout reads `91.7 · you found something: <name>, <place> — <note>` with a link to the station's site (↗).
2. **Connecting:** `TUNING IN…`.
3. **Playing:** red `ON AIR ■`. Pressing it stops.
4. **Off the air:** on an `error` event, or no `playing` within ~10 s, the readout reads `off the air right now — listen at <host> ↗` and the lamp returns to `▶ LISTEN`.

**Rules.**
- No sound without a press. No autoplay, no audio static, no sound effects.
- Tuning off a playing station stops and unloads the stream; tuning back shows `▶ LISTEN` again.
- No request reaches a station until the lamp is pressed.
- While playing, set Media Session metadata (title = name, artist = place).
- Out: volume control, live track metadata.

## 5. Integration

- **Way back home:** the header wordmark on every other page links to `/` (`src/components/Header.astro`).
- **Agent-readable output:** the Galley visibility integration reads rendered pages, so `/` stays in `llms.txt` and the sitemap; confirm in `dist/` after building.
- **Meta:** title "dencold" (bare), the old `index.md` description ("Dennis Coldwell's blog. Notes on software, tools and the things I learn building them."), default share image.
- **Theme:** the page ignores the stored light/dark choice and is dark. The choice still applies on every other page.

## 6. Failure handling

- **No JS:** the panel draws with the pointer on Writing, `TUNED` lit, preset 1 pressed in, three working preset links, no tuning and no listening.
- **Stream failure:** the Off the air state; no console errors, no retry loops.
- **Resizing mid-drag:** positions come from the scale's current box on each pointer event.

## 7. Testing

- **Unit (`node --test`):** `tuning.ts`: frequency ↔ position and clamping; nearest station; signal strength; snap inside and outside the radius; arrow, PageUp/PageDown (main stations only), Home/End; hidden-slot assignment for 0, 1, 5 and 8 streams and a refusal past 8. `stations.ts`: accepts a valid list; rejects `http://`, missing fields, 0 and 9 entries.
- **`npm run check` passes.**
- **Browser, by hand:** 1440 px, 390 px and 320 px; drag, keyboard, link hover/focus, every stream playing and stopping, a broken stream showing Off the air, reduced motion, VoiceOver over the slider, links and lamp, JS disabled.

## Out of scope

Meters, a tuning wheel, sound effects, volume control, wheel/trackpad tuning, live song metadata, remembering the last frequency, analytics, light mode on this page, and any change to pages other than `/`.

## Open item

Dennis supplies the station list (name, HTTPS stream URL, site, place, note for each). Implementation starts with placeholders; the final list must pass validation and the browser check before shipping.
