# Radio Dial Homepage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the template homepage with a dark, hi-fi-receiver-style tuner: three link stations (Writing, Topics, About) under a glowing FM scale, a draggable pointer, amber indicator lamps, and curated live streams hidden at unlabelled frequencies.

**Architecture:** `src/pages/index.astro` renders the tuner as semantic HTML (a `<nav>` of three real links) inside `Base.astro` with a new `bare` prop that drops the site header and footer. A DOM-free `tuning.ts` holds the arithmetic and is unit tested with `node --test`; `radio.ts` wires pointer, keyboard and link events to it and drives the lamps and readout; `player.ts` owns the single `<audio>` element. Station data comes from `src/data/stations.json`, validated at build time by `stations.ts`.

**Tech Stack:** Astro 7 (static output), vanilla TypeScript in an Astro `<script>`, scoped CSS, `node --test` (Node 26 runs `.ts` imports natively via type stripping).

**Spec:** `docs/superpowers/specs/2026-12-29-radio-homepage-design.md`
**Mockup:** https://claude.ai/artifact/CxidgR6SyXvUjua72ytnmS, the "Hi-fi tuner" row. Match it; where this plan and the mockup differ, this plan wins.

## Global Constraints

- No new dependencies. No UI framework, no canvas.
- Only `/` changes. Every other page must render exactly as before (`bare` defaults to `false`).
- The homepage is dark only and uses the tuner palette from spec §2, defined once as `--tuner-*` custom properties in `src/pages/index.astro`. No other page's tokens change.
- Tuner lettering (numbers, station names, lamps, FM label) is Instrument Sans at `font-stretch: 75%`, from `@fontsource-variable/instrument-sans/wdth.css` (already installed).
- Scale is 88.0–108.0 MHz. Main stations: 89.3 Writing, 96.5 Topics, 103.7 About. Hidden slots, in order: 91.7, 94.1, 99.1, 101.3, 106.3, 92.9, 107.5, 100.1. Capture radius ±0.4 MHz.
- PageUp/PageDown jump between main stations only.
- No sound without a press of the listen lamp. No autoplay, no audio static, no sound effects. No request to any stream until it's pressed.
- Stream and site URLs must be `https://`. 1 to 8 stations.
- Every interactive target is at least 44×44 px. Meaningful text at least 4.5:1 on `#050607`; unlit lamps are decorative and `aria-hidden`.
- `prefers-reduced-motion: reduce`: no pointer glide, no static animation, no mark pulse.
- Files that `node --test` imports (`tuning.ts`, `stations.ts`) use only erasable TypeScript (no `enum`, no parameter properties, no `namespace`) and import nothing.
- Commit messages are imperative ("Add x"). No `Co-Authored-By`, AI-attribution or "Generated with" lines anywhere (`.githooks/commit-msg` rejects them).
- Work on the `radio-homepage` branch.

## File map

| File | Responsibility |
|---|---|
| `src/components/radio/tuning.ts` | Pure tuner maths and the `DialStation` type |
| `src/components/radio/stations.ts` | Validates `stations.json` |
| `src/data/stations.json` | Dennis's curated streams (placeholders until he supplies them) |
| `src/layouts/Base.astro` | Gains `bare` prop |
| `src/pages/index.astro` | Homepage: station data, call sign, footer line, tuner palette |
| `src/components/radio/Dial.astro` | Tuner panel: scale, rail, hidden marks, station links, pointer, static, lamps |
| `src/components/radio/Readout.astro` | "Now tuned" line, hint, station site link, screen-reader announcer |
| `src/components/radio/radio.ts` | Tuning layer: events → `tuning.ts` → DOM |
| `src/components/radio/player.ts` | `<audio>` lifecycle for the hidden stations |
| `src/content/pages/index.md` | Deleted |
| `scripts/test/tuning.test.mjs`, `scripts/test/stations.test.mjs` | Unit tests |

---

### Task 1: Tuning logic

**Files:**
- Create: `src/components/radio/tuning.ts`
- Test: `scripts/test/tuning.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces (used by Tasks 3–5):
  - `MIN_FREQ = 88`, `MAX_FREQ = 108`, `STEP = 0.1`, `CAPTURE = 0.4`, `HIDDEN_SLOTS = [91.7, 94.1, 99.1, 101.3, 106.3, 92.9, 107.5, 100.1]`
  - `interface Tunable { freq: number }`
  - `interface DialStation extends Tunable { id: string; kind: "main" | "hidden"; label: string; nowPlaying: string; href?: string; place?: string; site?: string; stream?: string }`
  - `roundFreq(freq: number): number`, `clampFreq(freq: number): number`
  - `freqToRatio(freq: number): number`, `ratioToFreq(ratio: number): number`
  - `nearest<T extends Tunable>(stations: readonly T[], freq: number): { station: T; distance: number } | undefined`
  - `signal(distance: number): number` (1 on station → 0 at/after `CAPTURE`)
  - `tunedTo<T extends Tunable>(stations: readonly T[], freq: number): T | undefined`
  - `snap(stations: readonly Tunable[], freq: number): number`
  - `keyStep(jumps: readonly Tunable[], freq: number, key: string): number | undefined`, where `jumps` are the stations PageUp/PageDown land on (the main stations)
  - `hiddenFrequencies(count: number): number[]`, which throws `RangeError` past `HIDDEN_SLOTS.length`

- [ ] **Step 1: Write the failing test**

Create `scripts/test/tuning.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CAPTURE,
  clampFreq,
  freqToRatio,
  ratioToFreq,
  nearest,
  signal,
  tunedTo,
  snap,
  keyStep,
  hiddenFrequencies,
} from "../../src/components/radio/tuning.ts";

const mains = [
  { id: "writing", freq: 89.3 },
  { id: "topics", freq: 96.5 },
  { id: "about", freq: 103.7 },
];
const stations = [...mains, { id: "stream-1", freq: 91.7 }];

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test("frequency and position convert both ways and clamp to the scale", () => {
  assert.equal(freqToRatio(88), 0);
  assert.equal(freqToRatio(108), 1);
  assert.equal(freqToRatio(98), 0.5);
  assert.equal(freqToRatio(80), 0);
  assert.equal(ratioToFreq(0.5), 98);
  assert.equal(ratioToFreq(-1), 88);
  assert.equal(ratioToFreq(2), 108);
  assert.equal(ratioToFreq(freqToRatio(96.5)), 96.5);
  assert.equal(clampFreq(96.46), 96.5);
  assert.equal(clampFreq(89.3 + 0.1), 89.4);
});

test("nearest finds the closest station and its distance", () => {
  const hit = nearest(stations, 96.8);
  assert.equal(hit.station.id, "topics");
  close(hit.distance, 0.3);
  assert.equal(nearest(stations, 91.5).station.id, "stream-1");
  assert.equal(nearest([], 95), undefined);
});

test("signal is full on the station and gone at the edge of the capture radius", () => {
  assert.equal(signal(0), 1);
  close(signal(0.2), 0.5);
  assert.equal(signal(CAPTURE), 0);
  assert.equal(signal(2), 0);
});

test("tunedTo returns the station only inside its capture radius", () => {
  assert.equal(tunedTo(stations, 89.5).id, "writing");
  assert.equal(tunedTo(stations, 91.9).id, "stream-1");
  assert.equal(tunedTo(stations, 96.1), undefined);
  assert.equal(tunedTo(stations, 98), undefined);
});

test("snap pulls onto a station inside the radius and leaves the pointer alone outside it", () => {
  assert.equal(snap(stations, 96.2), 96.5);
  assert.equal(snap(stations, 103.4), 103.7);
  assert.equal(snap(stations, 91.5), 91.7);
  assert.equal(snap(stations, 96.1), 96.1);
  assert.equal(snap(stations, 98), 98);
});

test("keyStep moves by 0.1, jumps between main stations and goes to the ends", () => {
  assert.equal(keyStep(mains, 89.3, "ArrowRight"), 89.4);
  assert.equal(keyStep(mains, 89.3, "ArrowUp"), 89.4);
  assert.equal(keyStep(mains, 89.3, "ArrowLeft"), 89.2);
  assert.equal(keyStep(mains, 88, "ArrowDown"), 88);
  assert.equal(keyStep(mains, 90, "PageUp"), 96.5);
  assert.equal(keyStep(mains, 96.5, "PageUp"), 103.7);
  assert.equal(keyStep(mains, 103.7, "PageUp"), 103.7);
  assert.equal(keyStep(mains, 96.5, "PageDown"), 89.3);
  assert.equal(keyStep(mains, 89.3, "PageDown"), 89.3);
  assert.equal(keyStep(mains, 95, "Home"), 88);
  assert.equal(keyStep(mains, 95, "End"), 108);
  assert.equal(keyStep(mains, 95, "a"), undefined);
});

test("hiddenFrequencies fills the fixed slots in order", () => {
  assert.deepEqual(hiddenFrequencies(0), []);
  assert.deepEqual(hiddenFrequencies(1), [91.7]);
  assert.deepEqual(hiddenFrequencies(5), [91.7, 94.1, 99.1, 101.3, 106.3]);
  assert.deepEqual(hiddenFrequencies(8), [91.7, 94.1, 99.1, 101.3, 106.3, 92.9, 107.5, 100.1]);
  assert.throws(() => hiddenFrequencies(9), RangeError);
});

test("every hidden slot is at least 1.0 MHz from every main station", () => {
  for (const slot of hiddenFrequencies(8)) {
    for (const main of mains) assert.ok(Math.abs(slot - main.freq) >= 1, `${slot} is too close to ${main.freq}`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test scripts/test/tuning.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/components/radio/tuning.ts`.

- [ ] **Step 3: Write the implementation**

Create `src/components/radio/tuning.ts`:

```ts
// The home page tuner's arithmetic. It knows nothing about the DOM so that
// node --test can check it (scripts/test/tuning.test.mjs); radio.ts turns
// events into calls here. Frequencies are MHz, kept to one decimal.

export const MIN_FREQ = 88;
export const MAX_FREQ = 108;
export const STEP = 0.1;
/** How far either side of its frequency a station still comes in. */
export const CAPTURE = 0.4;
/**
 * Where the curated streams sit, filled in order. Unlabelled on the dial and
 * each at least 1 MHz from a main station, so they're found by tuning.
 */
export const HIDDEN_SLOTS = [91.7, 94.1, 99.1, 101.3, 106.3, 92.9, 107.5, 100.1] as const;

export interface Tunable {
  freq: number;
}

export interface DialStation extends Tunable {
  id: string;
  kind: "main" | "hidden";
  label: string;
  /** Main stations: what the readout shows. Hidden stations: Dennis's note. */
  nowPlaying: string;
  href?: string;
  place?: string;
  site?: string;
  stream?: string;
}

/** Rounding to one decimal also clears float noise such as 89.3 + 0.1 = 89.39999. */
export const roundFreq = (freq: number): number => Math.round(freq * 10) / 10;

export const clampFreq = (freq: number): number => roundFreq(Math.min(MAX_FREQ, Math.max(MIN_FREQ, freq)));

export const freqToRatio = (freq: number): number => (clampFreq(freq) - MIN_FREQ) / (MAX_FREQ - MIN_FREQ);

export const ratioToFreq = (ratio: number): number => clampFreq(MIN_FREQ + ratio * (MAX_FREQ - MIN_FREQ));

export function nearest<T extends Tunable>(stations: readonly T[], freq: number): { station: T; distance: number } | undefined {
  let best: { station: T; distance: number } | undefined;
  for (const station of stations) {
    const distance = roundFreq(Math.abs(station.freq - freq));
    if (!best || distance < best.distance) best = { station, distance };
  }
  return best;
}

export const signal = (distance: number): number => (distance >= CAPTURE ? 0 : 1 - distance / CAPTURE);

export function tunedTo<T extends Tunable>(stations: readonly T[], freq: number): T | undefined {
  const hit = nearest(stations, freq);
  return hit && hit.distance < CAPTURE ? hit.station : undefined;
}

/** Where the pointer comes to rest when let go: on a station inside its radius, otherwise where it is. */
export function snap(stations: readonly Tunable[], freq: number): number {
  return tunedTo(stations, freq)?.freq ?? clampFreq(freq);
}

/** The frequency a key press moves to, or undefined for keys the tuner ignores. */
export function keyStep(jumps: readonly Tunable[], freq: number, key: string): number | undefined {
  const freqs = jumps.map((station) => station.freq);
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return clampFreq(freq + STEP);
    case "ArrowLeft":
    case "ArrowDown":
      return clampFreq(freq - STEP);
    case "Home":
      return MIN_FREQ;
    case "End":
      return MAX_FREQ;
    case "PageUp": {
      const above = freqs.filter((f) => f > freq + STEP / 2);
      return above.length ? Math.min(...above) : clampFreq(freq);
    }
    case "PageDown": {
      const below = freqs.filter((f) => f < freq - STEP / 2);
      return below.length ? Math.max(...below) : clampFreq(freq);
    }
    default:
      return undefined;
  }
}

export function hiddenFrequencies(count: number): number[] {
  if (count > HIDDEN_SLOTS.length) throw new RangeError(`The dial has ${HIDDEN_SLOTS.length} hidden slots; ${count} stations don't fit.`);
  return HIDDEN_SLOTS.slice(0, Math.max(0, count));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test scripts/test/tuning.test.mjs`
Expected: PASS, 8 tests, 0 failures.

Run: `npm test`
Expected: PASS (the existing check-* tests still pass; the new file is picked up by the `scripts/test/*.test.mjs` glob).

- [ ] **Step 5: Commit**

```bash
git add src/components/radio/tuning.ts scripts/test/tuning.test.mjs
git commit -m "Add tuning logic for the radio dial homepage"
```

---

### Task 2: Station list and validation

**Files:**
- Create: `src/components/radio/stations.ts`
- Create: `src/data/stations.json`
- Test: `scripts/test/stations.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces (used by Task 3):
  - `interface StreamStation { name: string; stream: string; site: string; place: string; note: string }`
  - `MAX_STATIONS = 8`
  - `validateStations(raw: unknown): StreamStation[]`, which throws `Error` with a message naming `src/data/stations.json` and the station number.

- [ ] **Step 1: Write the failing test**

Create `scripts/test/stations.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateStations } from "../../src/components/radio/stations.ts";

const station = (overrides = {}) => ({
  name: "KALX 90.7",
  stream: "https://stream.example.org/kalx.mp3",
  site: "https://kalx.berkeley.edu",
  place: "Berkeley, CA",
  note: "Where I learned to love dead air.",
  ...overrides,
});

test("accepts a valid list and trims fields", () => {
  const result = validateStations([station({ name: "  KALX 90.7 " }), station()]);
  assert.equal(result.length, 2);
  assert.equal(result[0].name, "KALX 90.7");
  assert.deepEqual(Object.keys(result[0]).sort(), ["name", "note", "place", "site", "stream"]);
});

test("rejects anything that is not a list", () => {
  assert.throws(() => validateStations({}), /must be a list/);
});

test("rejects empty and oversized lists", () => {
  assert.throws(() => validateStations([]), /1 to 8 stations; it has 0/);
  assert.throws(() => validateStations(Array.from({ length: 9 }, () => station())), /1 to 8 stations; it has 9/);
});

test("rejects a missing or blank field, naming the station", () => {
  const { note, ...noNote } = station();
  assert.throws(() => validateStations([station(), noNote]), /station 2 is missing "note"/);
  assert.throws(() => validateStations([station({ place: "  " })]), /station 1 is missing "place"/);
});

test("rejects http stream and site addresses", () => {
  assert.throws(() => validateStations([station({ stream: "http://stream.example.org/kalx.mp3" })]), /"stream" must start with https:\/\//);
  assert.throws(() => validateStations([station({ site: "http://kalx.berkeley.edu" })]), /"site" must start with https:\/\//);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test scripts/test/stations.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/components/radio/stations.ts`.

- [ ] **Step 3: Write the implementation**

Create `src/components/radio/stations.ts`:

```ts
// The curated streams of the home page's hidden band, from
// src/data/stations.json. Checked when the site builds, so a bad entry stops
// the build instead of shipping a dial that tunes to nothing.

export interface StreamStation {
  name: string;
  stream: string;
  site: string;
  place: string;
  note: string;
}

export const MAX_STATIONS = 8;
const FILE = "src/data/stations.json";
const FIELDS = ["name", "stream", "site", "place", "note"] as const;
const SECURE = ["stream", "site"] as const;

export function validateStations(raw: unknown): StreamStation[] {
  if (!Array.isArray(raw)) throw new Error(`${FILE} must be a list of stations.`);
  if (raw.length < 1 || raw.length > MAX_STATIONS) {
    throw new Error(`${FILE} needs 1 to ${MAX_STATIONS} stations; it has ${raw.length}.`);
  }
  return raw.map((entry: unknown, index) => {
    const where = `${FILE}, station ${index + 1}`;
    if (typeof entry !== "object" || entry === null) throw new Error(`${where} is not an object.`);
    const record = entry as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const field of FIELDS) {
      const value = record[field];
      if (typeof value !== "string" || value.trim() === "") throw new Error(`${where} is missing "${field}".`);
      clean[field] = value.trim();
    }
    // Browsers refuse http audio on an https page, so an http stream would never play.
    for (const field of SECURE) {
      if (!clean[field].startsWith("https://")) throw new Error(`${where}: "${field}" must start with https://.`);
    }
    return clean as unknown as StreamStation;
  });
}
```

Create `src/data/stations.json` with placeholders. They pass validation and, because they don't resolve, exercise the "off the air" path until Dennis's list replaces them in Task 6:

```json
[
  {
    "name": "Placeholder One",
    "stream": "https://example.com/placeholder-1.mp3",
    "site": "https://example.com",
    "place": "Nowhere, CA",
    "note": "Stand-in until the real list arrives."
  },
  {
    "name": "Placeholder Two",
    "stream": "https://example.com/placeholder-2.mp3",
    "site": "https://example.com",
    "place": "Nowhere, CA",
    "note": "Stand-in until the real list arrives."
  },
  {
    "name": "Placeholder Three",
    "stream": "https://example.com/placeholder-3.mp3",
    "site": "https://example.com",
    "place": "Nowhere, CA",
    "note": "Stand-in until the real list arrives."
  },
  {
    "name": "Placeholder Four",
    "stream": "https://example.com/placeholder-4.mp3",
    "site": "https://example.com",
    "place": "Nowhere, CA",
    "note": "Stand-in until the real list arrives."
  },
  {
    "name": "Placeholder Five",
    "stream": "https://example.com/placeholder-5.mp3",
    "site": "https://example.com",
    "place": "Nowhere, CA",
    "note": "Stand-in until the real list arrives."
  }
]
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test scripts/test/stations.test.mjs`
Expected: PASS, 5 tests, 0 failures.

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/radio/stations.ts src/data/stations.json scripts/test/stations.test.mjs
git commit -m "Add station list validation for the hidden band"
```

---

### Task 3: Bare layout and the static tuner page

The homepage renders as the dark tuner and every link works with JavaScript off. No tuning yet.

**Files:**
- Modify: `src/layouts/Base.astro` (Props interface, destructuring, `<body>`)
- Create: `src/pages/index.astro`
- Create: `src/components/radio/Dial.astro`
- Create: `src/components/radio/Readout.astro`
- Delete: `src/content/pages/index.md`

**Interfaces:**
- Consumes: `DialStation`, `MIN_FREQ`, `MAX_FREQ`, `freqToRatio`, `hiddenFrequencies` from `tuning.ts` (Task 1); `validateStations` (Task 2); `getPosts`, `postsByTag` from `src/lib/blog.ts`; `plain`, `site`, `withBase` from `src/lib/site.ts`.
- Produces (used by Tasks 4–5), as DOM hooks:
  - `[data-dial]` with `data-stations` (JSON `DialStation[]`) and `data-initial` (number). CSS vars on it: `--pos` (0–1, pointer position) and `--static` (0–1). Classes JS toggles on it: `is-dragging`.
  - `[data-track]`: the dial area that takes pointer presses.
  - `[data-scale]`: the element whose width maps 88–108; positions are ratios of its box.
  - `[data-slider]`: the focusable slider region (Task 4 gives it `role="slider"`).
  - `[data-needle]`: the pointer (visual only).
  - `a[data-station="<id>"]`: main station links; `[data-mark="<id>"]`: hidden station marks. Class `is-tuned` marks the tuned one.
  - `[data-lamp="tuned"]`, `[data-lamp="muting"]`: lamps; class `is-lit`.
  - `[data-onair-off]`: the dark ON AIR lamp; `button[data-listen]` (starts `hidden`) holding `[data-listen-label]`, a lamp whose classes `is-lit` / `is-red` and text Task 5 sets.
  - `[data-readout-tag]`, `[data-readout-text]`, `[data-readout-hint]`, `a[data-site]` (starts `hidden`), `[data-announce]`.

- [ ] **Step 1: Add the `bare` prop to `Base.astro`**

In the `Props` interface, after `canonical?: string;`, add:

```ts
  /** Leave out the site header and footer: for a page that is its own navigation, like the home page. */
  bare?: boolean;
```

In the destructuring, after `canonical: canonicalOverride,`, add:

```ts
  bare = false,
```

In `<body>`, replace `<Header />` with `{!bare && <Header />}` and `<Footer />` with `{!bare && <Footer />}`.

- [ ] **Step 2: Create `src/components/radio/Readout.astro`**

```astro
---
// The line under the tuner: what the pointer is tuned to, a hint, and on a
// hidden station a link to its site. radio.ts rewrites it as the pointer
// moves; the announcer carries the settled result to screen readers, so a
// drag doesn't read out every step.
import type { DialStation } from "./tuning";

interface Props {
  station: DialStation;
}

const { station } = Astro.props;
---

<div class="readout">
  <p class="readout__line">
    <span class="readout__tag" data-readout-tag>Now tuned</span>
    <span data-readout-text>{station.freq.toFixed(1)} {station.label} — {station.nowPlaying}</span>
  </p>
  <p class="readout__hint" data-readout-hint></p>
  <a class="readout__site" data-site href="https://example.com" target="_blank" rel="noopener" hidden>station site ↗</a>
  <p class="visually-hidden" data-announce aria-live="polite"></p>
</div>

<style>
  .readout {
    min-block-size: 6rem;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: var(--space-2xs);
    text-align: center;
    font-family: var(--font-mono);
    font-size: var(--step--1);
  }

  .readout__line {
    max-inline-size: 42rem;
    margin: 0;
    line-height: 1.7;
    color: var(--tuner-readout);
  }

  .readout__tag {
    margin-inline-end: var(--space-xs);
    color: var(--tuner-readout-muted);
    letter-spacing: var(--tracking-caps);
    text-transform: uppercase;
  }

  .readout__hint {
    min-block-size: 1.5em;
    margin: 0;
    font-size: var(--step--2);
    color: var(--tuner-readout-muted);
  }

  .readout__site {
    display: inline-block;
    padding-block: var(--space-2xs);
    min-block-size: 44px;
    box-sizing: border-box;
    color: var(--tuner-glow);
  }

  .readout__site[hidden] {
    display: none;
  }
</style>
```

- [ ] **Step 3: Create `src/components/radio/Dial.astro`**

```astro
---
// The tuner panel, after the dial window of a 1970s hi-fi receiver. Without
// JavaScript it is three station links under a printed scale; radio.ts makes
// it tunable and lights the lamps. The hidden stations are the small marks on
// the rail, never labelled.
import Readout from "./Readout.astro";
import { MIN_FREQ, MAX_FREQ, freqToRatio, type DialStation } from "./tuning";

interface Props {
  stations: DialStation[];
  initial: number;
}

const { stations, initial } = Astro.props;
const main = stations.filter((station) => station.kind === "main");
const hidden = stations.filter((station) => station.kind === "hidden");
const start = main.find((station) => station.freq === initial) ?? main[0];
const numbers = Array.from({ length: (MAX_FREQ - MIN_FREQ) / 2 + 1 }, (_, index) => MIN_FREQ + index * 2);
const ticks = Array.from({ length: (MAX_FREQ - MIN_FREQ) * 5 + 1 }, (_, index) => ({ freq: MIN_FREQ + index / 5, major: index % 5 === 0 }));
---

<div class="tuner" data-dial data-stations={JSON.stringify(stations)} data-initial={initial} style={`--pos: ${freqToRatio(initial)}; --static: 0`}>
  <div class="tuner__panel">
    <div class="tuner__dial" data-track>
      <span class="tuner__band" aria-hidden="true">FM</span>
      <div class="tuner__scale" data-scale>
        <div class="tuner__slider" data-slider></div>
        <div class="tuner__numbers" aria-hidden="true">
          {
            numbers.map((freq) => (
              <span class:list={["tuner__number", { "tuner__number--minor": (freq - MIN_FREQ) % 4 !== 0 }]} style={`--at: ${freqToRatio(freq)}`}>
                {freq}
              </span>
            ))
          }
        </div>
        <div class="tuner__rail" aria-hidden="true">
          {ticks.map((tick) => <span class:list={["tuner__tick", { "tuner__tick--major": tick.major }]} style={`--at: ${freqToRatio(tick.freq)}`} />)}
          {hidden.map((station) => <span class="tuner__mark" data-mark={station.id} style={`--at: ${freqToRatio(station.freq)}`} />)}
        </div>
        <nav class="tuner__stations" aria-label="Sections">
          {
            main.map((station) => (
              <a class:list={["tuner__station", { "is-tuned": station === start }]} href={station.href} data-station={station.id} style={`--at: ${freqToRatio(station.freq)}`}>
                {station.label}
              </a>
            ))
          }
        </nav>
        <div class="tuner__pointer" data-needle aria-hidden="true"></div>
      </div>
      <div class="tuner__static" data-static aria-hidden="true"></div>
    </div>

    <div class="tuner__lamps">
      <span class="tuner__lamp is-lit" data-lamp="tuned" aria-hidden="true">Tuned</span>
      <span class="tuner__lamp tuner__lamp--blank" aria-hidden="true"></span>
      <span class="tuner__lamp" data-lamp="muting" aria-hidden="true">Muting</span>
      <span class="tuner__lamp tuner__lamp--blank" aria-hidden="true"></span>
      <span class="tuner__lamp" data-onair-off aria-hidden="true">On air</span>
      <button class="tuner__listen" type="button" data-listen hidden>
        <span class="tuner__lamp is-lit" data-listen-label>▶ Listen</span>
      </button>
    </div>
  </div>
  <Readout station={start} />
</div>

<style>
  .tuner {
    display: grid;
    gap: var(--space-m);
  }

  .tuner__panel {
    box-sizing: border-box;
    padding: 36px 64px 28px;
    background: var(--tuner-panel);
    border: 1px solid var(--tuner-edge);
    border-radius: 6px;
    box-shadow: inset 0 2px 24px rgb(0 0 0 / 0.9), 0 30px 60px rgb(0 0 0 / 0.6);
  }

  .tuner__dial {
    position: relative;
    block-size: 132px;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  .tuner__band,
  .tuner__number,
  .tuner__station,
  .tuner__lamp {
    font-family: var(--font-ui);
    font-stretch: 75%;
  }

  .tuner__band {
    position: absolute;
    inset-inline-start: 0;
    inset-block-start: 4px;
    font-size: 18px;
    letter-spacing: 0.08em;
    color: var(--tuner-glow);
    text-shadow: 0 0 6px rgb(46 139 255 / 0.8);
  }

  .tuner__scale {
    position: absolute;
    inset-block: 0;
    inset-inline: 56px 24px;
  }

  .tuner__slider {
    position: absolute;
    inset-inline: -12px;
    inset-block-start: 0;
    block-size: 78px;
    border-radius: 4px;
  }

  .tuner__slider[role="slider"] {
    cursor: ew-resize;
  }

  .tuner__slider:focus-visible,
  .tuner__station:focus-visible,
  .tuner__listen:focus-visible {
    outline: 2px solid var(--tuner-glow);
    outline-offset: 4px;
  }

  .tuner__numbers {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 0;
    block-size: 40px;
    pointer-events: none;
  }

  .tuner__number {
    position: absolute;
    inset-inline-start: calc(var(--at) * 100%);
    translate: -50% 0;
    font-size: 34px;
    font-weight: 500;
    line-height: 1;
    color: var(--tuner-glow);
    text-shadow: 0 0 5px rgb(46 139 255 / 0.9), 0 0 14px rgb(46 139 255 / 0.5);
  }

  .tuner__rail {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 50px;
    block-size: 18px;
    border-block: 2px solid var(--tuner-rail);
    box-shadow: 0 0 8px rgb(46 139 255 / 0.6), inset 0 0 6px rgb(46 139 255 / 0.35);
    pointer-events: none;
  }

  .tuner__tick {
    position: absolute;
    inset-inline-start: calc(var(--at) * 100%);
    inset-block-start: 5px;
    inline-size: 1px;
    block-size: 4px;
    background: var(--tuner-glow);
    opacity: 0.6;
  }

  .tuner__tick--major {
    inset-block-start: 1px;
    block-size: 12px;
    opacity: 0.95;
  }

  .tuner__mark {
    position: absolute;
    inset-inline-start: calc(var(--at) * 100%);
    inset-block-start: 6px;
    inline-size: 5px;
    block-size: 5px;
    margin-inline-start: -2px;
    border-radius: 50%;
    background: var(--tuner-bright);
    box-shadow: 0 0 6px var(--tuner-glow), 0 0 12px var(--tuner-halo);
    opacity: 0.55;
    animation: tuner-pulse 2.8s ease-in-out infinite;
  }

  .tuner__mark.is-tuned {
    opacity: 1;
    animation: none;
  }

  @keyframes tuner-pulse {
    50% {
      opacity: 0.35;
    }
  }

  .tuner__stations {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 84px;
    block-size: 48px;
  }

  .tuner__station {
    position: absolute;
    inset-inline-start: calc(var(--at) * 100%);
    translate: -50% 0;
    display: grid;
    place-items: center;
    min-inline-size: 44px;
    min-block-size: 44px;
    padding-inline: 8px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    white-space: nowrap;
    text-decoration: none;
    color: var(--tuner-glow);
    text-shadow: 0 0 5px rgb(46 139 255 / 0.8);
    transition: color var(--duration-fast) var(--ease-out), text-shadow var(--duration-fast) var(--ease-out);
  }

  .tuner__station:hover,
  .tuner__station.is-tuned {
    color: var(--tuner-bright);
    text-shadow: 0 0 6px var(--tuner-glow), 0 0 16px var(--tuner-halo), 0 0 28px var(--tuner-halo);
  }

  .tuner__pointer {
    position: absolute;
    inset-block-start: -10px;
    block-size: 90px;
    inset-inline-start: calc(var(--pos) * 100%);
    inline-size: 3px;
    translate: -50% 0;
    border-radius: 2px;
    background: var(--tuner-pointer);
    box-shadow: 0 0 4px #fff, 0 0 12px var(--tuner-pointer-glow), 0 0 26px rgb(255 190 110 / 0.7);
    pointer-events: none;
    transition: inset-inline-start 260ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  .tuner.is-dragging .tuner__pointer {
    transition: none;
  }

  .tuner__static {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 0;
    block-size: 78px;
    pointer-events: none;
    background: var(--tuner-glow);
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    mask-size: 160px 160px;
    opacity: calc(var(--static) * 0.3);
    transition: opacity 150ms ease-out;
    animation: tuner-hiss 0.5s steps(5) infinite;
  }

  @keyframes tuner-hiss {
    to {
      mask-position: 160px 80px;
    }
  }

  .tuner__lamps {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 14px;
    margin-block-start: 6px;
  }

  .tuner__lamp {
    box-sizing: border-box;
    min-inline-size: 110px;
    block-size: 30px;
    display: grid;
    place-items: center;
    padding-inline: 10px;
    border: 2px solid var(--tuner-lamp-off);
    border-radius: 3px;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--tuner-lamp-off-text);
  }

  .tuner__lamp--blank {
    border-color: var(--tuner-lamp-blank);
  }

  .tuner__lamp.is-lit {
    border-color: var(--tuner-amber);
    color: var(--tuner-amber);
    text-shadow: 0 0 6px var(--tuner-amber), 0 0 14px var(--tuner-amber);
  }

  .tuner__lamp.is-red {
    border-color: var(--tuner-red);
    color: var(--tuner-red);
    text-shadow: 0 0 6px var(--tuner-red), 0 0 14px var(--tuner-red);
  }

  .tuner__lamp[hidden],
  .tuner__listen[hidden] {
    display: none;
  }

  .tuner__listen {
    display: grid;
    place-items: center;
    min-block-size: 44px;
    margin-block: -7px;
    padding: 0;
    background: transparent;
    border: 0;
    cursor: pointer;
    font: inherit;
  }

  @media (max-width: 40rem) {
    .tuner__panel {
      padding: 20px 14px 18px;
    }

    .tuner__dial {
      block-size: 108px;
    }

    .tuner__band {
      inset-block-start: 2px;
      font-size: 14px;
    }

    .tuner__scale {
      inset-inline: 34px 14px;
    }

    .tuner__slider,
    .tuner__static {
      block-size: 58px;
    }

    .tuner__numbers {
      block-size: 26px;
    }

    .tuner__number {
      font-size: 22px;
    }

    .tuner__number--minor,
    .tuner__lamp--blank {
      display: none;
    }

    .tuner__rail {
      inset-block-start: 32px;
    }

    .tuner__stations {
      inset-block-start: 62px;
    }

    .tuner__station {
      font-size: 14px;
    }

    .tuner__pointer {
      inset-block-start: -8px;
      block-size: 70px;
    }

    .tuner__lamps {
      gap: 8px;
    }

    .tuner__lamp {
      min-inline-size: 84px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tuner__pointer,
    .tuner__station,
    .tuner__static {
      transition: none;
    }

    .tuner__static,
    .tuner__mark {
      animation: none;
    }
  }
</style>
```

- [ ] **Step 4: Create `src/pages/index.astro`**

```astro
---
// The home page: a hi-fi tuner that routes to the rest of the site. The three
// stations are plain links; radio.ts makes the dial tunable and plays the
// streams hidden on it (src/data/stations.json). Dark only, by design.
// Design: docs/superpowers/specs/2026-12-29-radio-homepage-design.md
import "@fontsource-variable/instrument-sans/wdth.css";
import { getEntry } from "astro:content";
import Base from "../layouts/Base.astro";
import Dial from "../components/radio/Dial.astro";
import { hiddenFrequencies, type DialStation } from "../components/radio/tuning";
import { validateStations } from "../components/radio/stations";
import stationsData from "../data/stations.json";
import { getPosts, postsByTag } from "../lib/blog";
import { plain, site, withBase } from "../lib/site";

const posts = await getPosts();
const topTags = postsByTag(posts)
  .sort((a, b) => b.posts.length - a.posts.length)
  .slice(0, 3)
  .map((entry) => entry.tag);
const about = await getEntry("pages", "about");
const intro = about?.data.sections.find((section) => (section as { type?: string }).type === "intro") as { text?: string } | undefined;
const aboutLine = intro?.text ? plain(intro.text) : site.tagline;

const main: DialStation[] = [
  {
    id: "writing",
    kind: "main",
    freq: 89.3,
    label: "Writing",
    href: withBase("/blog/"),
    nowPlaying: posts[0] ? `“${plain(posts[0].data.title)}”` : "New writing soon.",
  },
  { id: "topics", kind: "main", freq: 96.5, label: "Topics", href: withBase("/tags/"), nowPlaying: topTags.join(" · ") },
  { id: "about", kind: "main", freq: 103.7, label: "About", href: withBase("/about/"), nowPlaying: aboutLine },
];

const streams = validateStations(stationsData);
const hidden: DialStation[] = hiddenFrequencies(streams.length).map((freq, index) => ({
  id: `stream-${index + 1}`,
  kind: "hidden",
  freq,
  label: streams[index].name,
  nowPlaying: streams[index].note,
  place: streams[index].place,
  site: streams[index].site,
  stream: streams[index].stream,
}));

const more = [
  { label: "Archive", href: "/archive/" },
  { label: "Search", href: "/search/" },
  { label: "RSS", href: "/rss.xml" },
  { label: "Resume", href: "/resume/dennis-coldwell.pdf" },
];
---

<Base title={site.name} description="Dennis Coldwell's blog. Notes on software, tools and the things I learn building them." bareTitle bare>
  <div class="radio">
    <header class="radio__callsign">
      <h1 class="radio__name">{site.name}</h1>
      <p class="radio__id">KDEN · Berkeley, CA</p>
      <p class="radio__tagline">{site.tagline}</p>
    </header>

    <Dial stations={[...main, ...hidden]} initial={89.3} />

    <footer class="radio__footer">
      <nav aria-label="More">
        <ul class="radio__more">
          {
            more.map((link) => (
              <li>
                <a href={withBase(link.href)}>{link.label}</a>
              </li>
            ))
          }
        </ul>
      </nav>
    </footer>
  </div>
</Base>

<style>
  /* The tuner palette (spec §2). This page is dark whatever the stored
     light/dark choice; every other page keeps it. */
  /* html:root and html body outrank global.css's :root[data-theme] and body
     rules whatever order the stylesheets load in. */
  :global(html:root),
  :global(html:root[data-theme]) {
    color-scheme: dark;
  }

  :global(html body) {
    background: #050607;
  }

  .radio {
    --tuner-bg: #050607;
    --tuner-panel: #08090b;
    --tuner-edge: #1b1e23;
    --tuner-glow: #7fc8ff;
    --tuner-halo: #2e8bff;
    --tuner-rail: #5fb4ff;
    --tuner-bright: #e9f6ff;
    --tuner-pointer: #fff6e6;
    --tuner-pointer-glow: #ffd08a;
    --tuner-amber: #f2a33a;
    --tuner-red: #ff5a3c;
    --tuner-lamp-off: #2a2520;
    --tuner-lamp-off-text: #3a332b;
    --tuner-lamp-blank: #17161a;
    --tuner-text: #ece6d8;
    --tuner-tagline: #c9c3b6;
    --tuner-muted: #9aa3ad;
    --tuner-readout: #cfe6f7;
    --tuner-readout-muted: #8aa0b2;

    box-sizing: border-box;
    min-block-size: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr auto;
    align-items: center;
    gap: var(--space-xl);
    inline-size: min(100% - 2 * var(--page-margin), 1100px);
    margin-inline: auto;
    padding-block: var(--space-xl) var(--space-l);
    background: var(--tuner-bg);
    color: var(--tuner-text);
  }

  .radio__callsign {
    display: grid;
    justify-items: center;
    gap: var(--space-2xs);
    text-align: center;
  }

  .radio__name {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(3.5rem, 2rem + 6vw, 5.5rem);
    font-weight: 400;
    letter-spacing: -0.02em;
    line-height: 1;
    color: var(--tuner-text);
  }

  .radio__id {
    margin: 0;
    font-family: var(--font-mono);
    font-size: var(--step--2);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--tuner-muted);
  }

  .radio__tagline {
    margin: 0;
    font-family: var(--font-text);
    font-style: italic;
    font-size: var(--step-1);
    color: var(--tuner-tagline);
  }

  .radio__footer {
    display: flex;
    justify-content: center;
    font-family: var(--font-mono);
    font-size: var(--step--1);
  }

  .radio__more {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-m);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .radio__more a {
    display: inline-block;
    min-block-size: 44px;
    box-sizing: border-box;
    padding-block: var(--space-2xs);
    color: var(--tuner-muted);
  }

  .radio__more a:focus-visible {
    outline: 2px solid var(--tuner-glow);
    outline-offset: 4px;
  }
</style>
```

- [ ] **Step 5: Delete the template homepage**

```bash
git rm src/content/pages/index.md
```

- [ ] **Step 6: Build and verify**

Run: `npx astro check`
Expected: 0 errors. If the `about?.data.sections.find(...)` line errors on the union type, the cast is the fix; do not change the content schema.

Run: `npx astro build`
Expected: success, with no warning about two routes claiming `/`.

Run:
```bash
grep -o 'data-station="[a-z]*"' dist/index.html
grep -o 'data-mark=' dist/index.html | wc -l
grep -c 'class="site-header' dist/index.html
grep -c 'class="site-header' dist/about/index.html
grep -n 'www.dencold.com/' dist/llms.txt | head -3
grep -c '<loc>https://www.dencold.com/</loc>' dist/sitemap.xml
```
Expected: the three station ids `writing`, `topics`, `about`; `5` hidden marks (one per placeholder); `0` site headers on the homepage and `1` on `/about/`; `llms.txt` lists the home page; `1` sitemap entry for `/`. If either of the last two is missing, read `src/galley/visibility/site.js` (`planSite`, which works from rendered HTML) and fix it before going on.

Run `npx astro preview` and open `http://localhost:4321/` with JavaScript disabled in dev tools. Put it next to the mockup's "Hi-fi tuner · Desktop" artboard. Expected: the same panel, with the pointer on 89.3, WRITING bright, TUNED lit, five faint marks on the rail; the readout shows Writing and the latest post title; three working links; the footer line. Then at 390 px wide: numbers every 4, smaller names, no blank lamps, nothing overlapping.

Then open `/about/` and switch it to light mode with the header toggle, and go back to `/`. Expected: the homepage is still dark, and `/about/` is still light.

- [ ] **Step 7: Run the full check**

Run: `npm run check`
Expected: PASS (tests, contrast, astro check, build, links, redirects).

- [ ] **Step 8: Commit**

```bash
git add src/layouts/Base.astro src/pages/index.astro src/components/radio/Dial.astro src/components/radio/Readout.astro
git commit -m "Add the hi-fi tuner homepage in place of the template one"
```

---

### Task 4: Tunable dial

**Files:**
- Create: `src/components/radio/radio.ts`
- Modify: `src/components/radio/Dial.astro` (add a `<script>` after the root `</div>`)

**Interfaces:**
- Consumes: from `tuning.ts`: `clampFreq`, `freqToRatio`, `keyStep`, `nearest`, `ratioToFreq`, `signal`, `snap`, `tunedTo`, `DialStation`. DOM hooks from Task 3.
- Produces: `initRadio(): void`. Task 5 replaces this file with a version that adds the player.

- [ ] **Step 1: Create `src/components/radio/radio.ts`**

```ts
// The tuning layer of the home page. The slider region over the scale tunes by
// drag or keys; letting go near a station snaps onto it; the lamps follow the
// signal. Tuning never navigates: the station links in Dial.astro do that, and
// they work without any of this.
import { clampFreq, freqToRatio, keyStep, nearest, ratioToFreq, signal, snap, tunedTo, type DialStation } from "./tuning";

/** How long key presses have to pause before the readout is announced. */
const SETTLE_MS = 250;

const HINTS = {
  static: "Drag the dial, or use the arrow keys. Some frequencies aren't on the label.",
  main: "↵ / tap the station to go",
  hidden: "Press the lit lamp to listen.",
};

const required = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`radio: missing ${selector}`);
  return element;
};

export function initRadio(): void {
  const dial = document.querySelector<HTMLElement>("[data-dial]");
  if (!dial) return;

  const stations: DialStation[] = JSON.parse(dial.dataset.stations ?? "[]");
  const mains = stations.filter((station) => station.kind === "main");
  const track = required<HTMLElement>(dial, "[data-track]");
  const scale = required<HTMLElement>(dial, "[data-scale]");
  const slider = required<HTMLElement>(dial, "[data-slider]");
  const tunedLamp = required<HTMLElement>(dial, '[data-lamp="tuned"]');
  const mutingLamp = required<HTMLElement>(dial, '[data-lamp="muting"]');
  const readoutTag = required<HTMLElement>(dial, "[data-readout-tag]");
  const readoutText = required<HTMLElement>(dial, "[data-readout-text]");
  const hint = required<HTMLElement>(dial, "[data-readout-hint]");
  const siteLink = required<HTMLAnchorElement>(dial, "a[data-site]");
  const announcer = required<HTMLElement>(dial, "[data-announce]");
  const links = new Map([...dial.querySelectorAll<HTMLAnchorElement>("a[data-station]")].map((link) => [link.dataset.station ?? "", link]));
  const marks = new Map([...dial.querySelectorAll<HTMLElement>("[data-mark]")].map((mark) => [mark.dataset.mark ?? "", mark]));

  let freq = clampFreq(Number(dial.dataset.initial ?? 89.3));
  let tuned: DialStation | undefined;
  let rendered = false;
  let dragging = false;
  let settleTimer: number | undefined;

  slider.setAttribute("role", "slider");
  slider.setAttribute("aria-label", "Tuner");
  slider.setAttribute("aria-valuemin", "88");
  slider.setAttribute("aria-valuemax", "108");
  slider.tabIndex = 0;

  function render(station: DialStation | undefined): void {
    siteLink.hidden = station?.kind !== "hidden";
    if (!station) {
      readoutTag.textContent = "Searching";
      readoutText.textContent = `${freq.toFixed(1)} · · · static · · ·`;
      hint.textContent = HINTS.static;
      return;
    }
    readoutTag.textContent = "Now tuned";
    if (station.kind === "main") {
      readoutText.textContent = `${station.freq.toFixed(1)} ${station.label} — ${station.nowPlaying}`;
      hint.textContent = HINTS.main;
      return;
    }
    readoutText.textContent = `${station.freq.toFixed(1)} · you found something: ${station.label}, ${station.place} — ${station.nowPlaying}`;
    hint.textContent = HINTS.hidden;
    if (station.site) {
      siteLink.href = station.site;
      siteLink.textContent = `${new URL(station.site).host} ↗`;
    }
  }

  function tune(next: number, { announce }: { announce: boolean }): void {
    freq = clampFreq(next);
    const hit = nearest(stations, freq);
    const strength = hit ? signal(hit.distance) : 0;
    const station = tunedTo(stations, freq);

    dial.style.setProperty("--pos", String(freqToRatio(freq)));
    dial.style.setProperty("--static", String(1 - strength));
    tunedLamp.classList.toggle("is-lit", strength > 0.75);
    mutingLamp.classList.toggle("is-lit", strength === 0);
    for (const [id, link] of links) link.classList.toggle("is-tuned", id === station?.id);
    for (const [id, mark] of marks) mark.classList.toggle("is-tuned", id === station?.id);

    const name = !station ? "static" : station.kind === "main" ? station.label : "a hidden station";
    slider.setAttribute("aria-valuenow", freq.toFixed(1));
    slider.setAttribute("aria-valuetext", `${freq.toFixed(1)}, ${name}`);

    // Static text follows every step; a station's text only changes when the station does.
    if (!rendered || !station || station.id !== tuned?.id) render(station);
    tuned = station;
    rendered = true;

    if (announce) announcer.textContent = `${readoutTag.textContent} ${readoutText.textContent}`;
  }

  function settleSoon(): void {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => tune(freq, { announce: true }), SETTLE_MS);
  }

  const freqAt = (clientX: number): number => {
    const box = scale.getBoundingClientRect();
    return ratioToFreq((clientX - box.left) / box.width);
  };

  track.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target as Element).closest("a, button")) return;
    event.preventDefault();
    dragging = true;
    dial.classList.add("is-dragging");
    track.setPointerCapture(event.pointerId);
    slider.focus({ preventScroll: true });
    tune(freqAt(event.clientX), { announce: false });
  });

  track.addEventListener("pointermove", (event) => {
    if (dragging) tune(freqAt(event.clientX), { announce: false });
  });

  const release = (): void => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove("is-dragging");
    tune(snap(stations, freq), { announce: true });
  };
  track.addEventListener("pointerup", release);
  track.addEventListener("pointercancel", release);

  slider.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      if (tuned?.kind === "main" && tuned.href) window.location.assign(tuned.href);
      return;
    }
    const next = keyStep(mains, freq, event.key);
    if (next === undefined) return;
    event.preventDefault();
    tune(next, { announce: false });
    settleSoon();
  });

  for (const [id, link] of links) {
    const station = stations.find((candidate) => candidate.id === id);
    if (!station) continue;
    link.addEventListener("pointerenter", () => {
      if (!dragging) tune(station.freq, { announce: false });
    });
    link.addEventListener("focus", () => tune(station.freq, { announce: false }));
  }

  tune(freq, { announce: false });
}
```

- [ ] **Step 2: Load it from `Dial.astro`**

In `src/components/radio/Dial.astro`, between the closing `</div>` of `.tuner` and `<style>`, add:

```astro
<script>
  import { initRadio } from "./radio";
  initRadio();
</script>
```

- [ ] **Step 3: Type check and build**

Run: `npx astro check && npx astro build`
Expected: 0 errors; build succeeds; `dist/index.html` references one bundled `/_astro/*.js` script.

- [ ] **Step 4: Verify in the browser**

Run `npx astro dev` and open `http://localhost:4321/` at desktop width, next to the mockup. Check each item and fix anything that fails before committing:

1. Hover over TOPICS: the pointer glides to 96.5, TOPICS brightens, TUNED stays lit, and the readout shows the top tags. Clicking goes to `/tags/`.
2. Tab into the page: focusing each station link moves the pointer. Tab on to the slider: a visible focus ring around the scale.
3. With the slider focused: → moves 0.1; PageUp/PageDown jump 89.3 → 96.5 → 103.7 and skip the hidden stations; Home/End go to 88.0/108.0; Enter on a main station navigates there.
4. Drag from 90 to 96.2 and let go: the pointer snaps to 96.5. Between stations the static shows, MUTING lights and TUNED goes out; near a station both fade the other way.
5. Let go at 98.0: the pointer stays, the readout says `Searching 98.0 · · · static · · ·`, and the hint mentions frequencies that aren't on the label.
6. Drag onto a hidden mark (91.7): the mark goes bright, the readout says "you found something" with the placeholder name, the hint says to press the lit lamp, and the site link shows. (The lamp itself comes in Task 5.)
7. Clicking a station name that sits under the pointer navigates; it never starts a drag.
8. Dev tools → Rendering → emulate `prefers-reduced-motion: reduce`: the pointer jumps, the static and the marks stay still.
9. 390 px and 320 px wide with touch emulation: drag works, stations don't overlap, and the page still scrolls vertically if it needs to.
10. VoiceOver (⌘F5) on the slider: "Tuner, slider, 89.3, Writing"; on a hidden station, "a hidden station"; after arrow keys settle, it reads the readout line once.

- [ ] **Step 5: Commit**

```bash
git add src/components/radio/radio.ts src/components/radio/Dial.astro
git commit -m "Make the homepage tuner tunable"
```

---

### Task 5: Hidden stations play

**Files:**
- Create: `src/components/radio/player.ts`
- Modify: `src/components/radio/radio.ts` (replace the whole file)

**Interfaces:**
- Consumes: `DialStation` from `tuning.ts`; DOM hooks `button[data-listen]`, `[data-listen-label]`, `[data-onair-off]` from Task 3.
- Produces:
  - `type PlayerState = "idle" | "connecting" | "playing" | "error"`
  - `interface Player { readonly state: PlayerState; readonly station: DialStation | undefined; play(station: DialStation): void; stop(): void }`
  - `createPlayer(onChange: (state: PlayerState) => void): Player`

- [ ] **Step 1: Create `src/components/radio/player.ts`**

```ts
// One <audio> element shared by the hidden stations. Nothing is fetched until
// play(), and stop() unloads the stream, so a phone stops spending data as soon
// as the pointer moves off.
import type { DialStation } from "./tuning";

export type PlayerState = "idle" | "connecting" | "playing" | "error";

export interface Player {
  readonly state: PlayerState;
  readonly station: DialStation | undefined;
  play(station: DialStation): void;
  stop(): void;
}

/** A stream that hasn't started playing by now counts as off the air. */
const CONNECT_TIMEOUT_MS = 10_000;

export function createPlayer(onChange: (state: PlayerState) => void): Player {
  const audio = new Audio();
  audio.preload = "none";
  let state: PlayerState = "idle";
  let station: DialStation | undefined;
  let timer: number | undefined;

  const set = (next: PlayerState): void => {
    state = next;
    onChange(next);
  };

  // Clears `station` first, so events the unload itself fires are ignored.
  const unload = (): void => {
    window.clearTimeout(timer);
    station = undefined;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  };

  const fail = (): void => {
    if (!station) return;
    unload();
    set("error");
  };

  audio.addEventListener("playing", () => {
    if (!station) return;
    window.clearTimeout(timer);
    set("playing");
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: station.label, artist: station.place ?? "" });
    }
  });
  audio.addEventListener("error", fail);

  return {
    get state() {
      return state;
    },
    get station() {
      return station;
    },
    play(next) {
      unload();
      if (!next.stream) return;
      const current = next;
      station = current;
      set("connecting");
      timer = window.setTimeout(fail, CONNECT_TIMEOUT_MS);
      audio.src = current.stream;
      // A stop() or a newer play() rejects this promise; only fail the stream it belongs to.
      audio.play().catch(() => {
        if (station === current) fail();
      });
    },
    stop() {
      if (state === "idle") return;
      unload();
      set("idle");
    },
  };
}
```

- [ ] **Step 2: Replace `src/components/radio/radio.ts`**

This is Task 4's file with the player added: the new imports and lookups, `showListen`, `showPlayer`, the lamp's click handler, a stop when tuning away, and the listen-lamp lines in `render`.

```ts
// The tuning layer of the home page. The slider region over the scale tunes by
// drag or keys; letting go near a station snaps onto it; the lamps follow the
// signal. On a hidden station the ON AIR lamp becomes the play button.
// Tuning never navigates: the station links in Dial.astro do that, and they
// work without any of this.
import { clampFreq, freqToRatio, keyStep, nearest, ratioToFreq, signal, snap, tunedTo, type DialStation } from "./tuning";
import { createPlayer, type PlayerState } from "./player";

/** How long key presses have to pause before the readout is announced. */
const SETTLE_MS = 250;

const HINTS = {
  static: "Drag the dial, or use the arrow keys. Some frequencies aren't on the label.",
  main: "↵ / tap the station to go",
  hidden: "Press the lit lamp to listen.",
};

const LISTEN_LABELS: Record<PlayerState, string> = {
  idle: "▶ Listen",
  error: "▶ Listen",
  connecting: "Tuning in…",
  playing: "On air ■",
};

const required = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`radio: missing ${selector}`);
  return element;
};

export function initRadio(): void {
  const dial = document.querySelector<HTMLElement>("[data-dial]");
  if (!dial) return;

  const stations: DialStation[] = JSON.parse(dial.dataset.stations ?? "[]");
  const mains = stations.filter((station) => station.kind === "main");
  const track = required<HTMLElement>(dial, "[data-track]");
  const scale = required<HTMLElement>(dial, "[data-scale]");
  const slider = required<HTMLElement>(dial, "[data-slider]");
  const tunedLamp = required<HTMLElement>(dial, '[data-lamp="tuned"]');
  const mutingLamp = required<HTMLElement>(dial, '[data-lamp="muting"]');
  const onAirOff = required<HTMLElement>(dial, "[data-onair-off]");
  const listenButton = required<HTMLButtonElement>(dial, "button[data-listen]");
  const listenLabel = required<HTMLElement>(dial, "[data-listen-label]");
  const readoutTag = required<HTMLElement>(dial, "[data-readout-tag]");
  const readoutText = required<HTMLElement>(dial, "[data-readout-text]");
  const hint = required<HTMLElement>(dial, "[data-readout-hint]");
  const siteLink = required<HTMLAnchorElement>(dial, "a[data-site]");
  const announcer = required<HTMLElement>(dial, "[data-announce]");
  const links = new Map([...dial.querySelectorAll<HTMLAnchorElement>("a[data-station]")].map((link) => [link.dataset.station ?? "", link]));
  const marks = new Map([...dial.querySelectorAll<HTMLElement>("[data-mark]")].map((mark) => [mark.dataset.mark ?? "", mark]));

  let freq = clampFreq(Number(dial.dataset.initial ?? 89.3));
  let tuned: DialStation | undefined;
  let rendered = false;
  let dragging = false;
  let settleTimer: number | undefined;

  slider.setAttribute("role", "slider");
  slider.setAttribute("aria-label", "Tuner");
  slider.setAttribute("aria-valuemin", "88");
  slider.setAttribute("aria-valuemax", "108");
  slider.tabIndex = 0;

  const player = createPlayer(showPlayer);

  function showListen(station: DialStation | undefined): void {
    const onHidden = station?.kind === "hidden";
    listenButton.hidden = !onHidden;
    onAirOff.hidden = onHidden;
  }

  function showPlayer(state: PlayerState): void {
    listenLabel.textContent = LISTEN_LABELS[state];
    listenLabel.classList.toggle("is-red", state === "playing");
    if (state === "error" && tuned?.kind === "hidden" && tuned.site) {
      readoutText.textContent = `off the air right now — listen at ${new URL(tuned.site).host} ↗`;
      announcer.textContent = readoutText.textContent;
    }
  }

  listenButton.addEventListener("click", () => {
    if (player.state === "connecting" || player.state === "playing") player.stop();
    else if (tuned?.kind === "hidden") player.play(tuned);
  });

  function render(station: DialStation | undefined): void {
    siteLink.hidden = station?.kind !== "hidden";
    showListen(station);
    if (!station) {
      readoutTag.textContent = "Searching";
      readoutText.textContent = `${freq.toFixed(1)} · · · static · · ·`;
      hint.textContent = HINTS.static;
      return;
    }
    readoutTag.textContent = "Now tuned";
    if (station.kind === "main") {
      readoutText.textContent = `${station.freq.toFixed(1)} ${station.label} — ${station.nowPlaying}`;
      hint.textContent = HINTS.main;
      return;
    }
    readoutText.textContent = `${station.freq.toFixed(1)} · you found something: ${station.label}, ${station.place} — ${station.nowPlaying}`;
    hint.textContent = HINTS.hidden;
    if (station.site) {
      siteLink.href = station.site;
      siteLink.textContent = `${new URL(station.site).host} ↗`;
    }
    // Arriving on a station after a failed one starts fresh, with ▶ showing.
    if (player.state === "error") player.stop();
    else showPlayer(player.state);
  }

  function tune(next: number, { announce }: { announce: boolean }): void {
    freq = clampFreq(next);
    const hit = nearest(stations, freq);
    const strength = hit ? signal(hit.distance) : 0;
    const station = tunedTo(stations, freq);

    dial.style.setProperty("--pos", String(freqToRatio(freq)));
    dial.style.setProperty("--static", String(1 - strength));
    tunedLamp.classList.toggle("is-lit", strength > 0.75);
    mutingLamp.classList.toggle("is-lit", strength === 0);
    for (const [id, link] of links) link.classList.toggle("is-tuned", id === station?.id);
    for (const [id, mark] of marks) mark.classList.toggle("is-tuned", id === station?.id);

    // Moving off a playing station turns it off, like a real radio.
    if (player.station && player.station.id !== station?.id) player.stop();

    const name = !station ? "static" : station.kind === "main" ? station.label : "a hidden station";
    slider.setAttribute("aria-valuenow", freq.toFixed(1));
    slider.setAttribute("aria-valuetext", `${freq.toFixed(1)}, ${name}`);

    // Static text follows every step; a station's text only changes when the station does.
    if (!rendered || !station || station.id !== tuned?.id) {
      tuned = station;
      render(station);
    }
    tuned = station;
    rendered = true;

    if (announce) announcer.textContent = `${readoutTag.textContent} ${readoutText.textContent}`;
  }

  function settleSoon(): void {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => tune(freq, { announce: true }), SETTLE_MS);
  }

  const freqAt = (clientX: number): number => {
    const box = scale.getBoundingClientRect();
    return ratioToFreq((clientX - box.left) / box.width);
  };

  track.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target as Element).closest("a, button")) return;
    event.preventDefault();
    dragging = true;
    dial.classList.add("is-dragging");
    track.setPointerCapture(event.pointerId);
    slider.focus({ preventScroll: true });
    tune(freqAt(event.clientX), { announce: false });
  });

  track.addEventListener("pointermove", (event) => {
    if (dragging) tune(freqAt(event.clientX), { announce: false });
  });

  const release = (): void => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove("is-dragging");
    tune(snap(stations, freq), { announce: true });
  };
  track.addEventListener("pointerup", release);
  track.addEventListener("pointercancel", release);

  slider.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      if (tuned?.kind === "main" && tuned.href) window.location.assign(tuned.href);
      return;
    }
    const next = keyStep(mains, freq, event.key);
    if (next === undefined) return;
    event.preventDefault();
    tune(next, { announce: false });
    settleSoon();
  });

  for (const [id, link] of links) {
    const station = stations.find((candidate) => candidate.id === id);
    if (!station) continue;
    link.addEventListener("pointerenter", () => {
      if (!dragging) tune(station.freq, { announce: false });
    });
    link.addEventListener("focus", () => tune(station.freq, { announce: false }));
  }

  tune(freq, { announce: false });
}
```

`tuned` is set before `render` runs so the error path in `showPlayer`, which `render` can trigger through `player.stop()`, sees the station being rendered.

- [ ] **Step 3: Type check and build**

Run: `npx astro check && npx astro build`
Expected: 0 errors; build succeeds.

- [ ] **Step 4: Verify the failure path with the placeholders**

Run `npx astro dev`, open `http://localhost:4321/`, and open dev tools → Network.

1. Load the page and tune around: no requests to `example.com`, and the ON AIR lamp stays dark.
2. Drag onto 91.7: the dark ON AIR lamp is replaced by an amber `▶ LISTEN` lamp that takes focus with Tab and has a focus ring.
3. Press it: it reads `TUNING IN…`, a request to `example.com/placeholder-1.mp3` appears, then the readout says `off the air right now — listen at example.com ↗` and the lamp goes back to `▶ LISTEN`. No uncaught errors in the console.
4. Tune off and back to 91.7: the normal "you found something" line returns with `▶ LISTEN`.

- [ ] **Step 5: Verify the playing path with a real stream (local only, do not commit)**

Temporarily set the first entry's `stream` in `src/data/stations.json` to `https://ice1.somafm.com/groovesalad-128-mp3`. In the dev server:

1. Tune to 91.7 and press `▶ LISTEN`: sound starts within a few seconds and the lamp turns red, `ON AIR ■`.
2. Press it again: sound stops, the lamp returns to amber `▶ LISTEN`, and the Network panel shows the stream connection closed.
3. Press it, then drag the pointer away: sound stops at once and the lamp goes dark.
4. Press it, then hover a station name so the pointer glides away: sound stops.
5. With sound playing, the macOS Now Playing menu-bar item shows the station name and place.
6. Reload: no sound until the lamp is pressed.

Then restore the file: `git checkout src/data/stations.json`.

- [ ] **Step 6: Commit**

```bash
git add src/components/radio/player.ts src/components/radio/radio.ts
git commit -m "Play the hidden stations on the homepage tuner"
```

---

### Task 6: Real stations and final verification

**Blocked on Dennis:** needs the curated list (name, HTTPS stream URL, station site, place, note for each, about 5; at most 8).

**Files:**
- Modify: `src/data/stations.json`

**Interfaces:**
- Consumes: `validateStations` (Task 2), the full page (Tasks 3–5).
- Produces: the shippable branch.

- [ ] **Step 1: Replace the placeholders**

Write Dennis's entries into `src/data/stations.json` in the order he gives them, using the same five fields as the placeholders. They fill the hidden slots in order (91.7, 94.1, 99.1, 101.3, 106.3, then 92.9, 107.5, 100.1). Any entry whose stream is only `http://` goes back to Dennis for an HTTPS address; don't drop or rewrite it silently.

- [ ] **Step 2: Confirm the build accepts the list**

Run: `npx astro build`
Expected: success. A validation error names the file and the station number: fix that entry.

- [ ] **Step 3: Play every station**

Run `npx astro dev`. Drag (or arrow-key) to each mark on the rail, press `▶ LISTEN`, confirm it plays within 10 seconds, then stop it. Note any that go "off the air" and report them to Dennis with the stream URL rather than removing them.

- [ ] **Step 4: Full check**

Run: `npm run check`
Expected: PASS (tests, contrast, astro check, build, links, redirects).

- [ ] **Step 5: Final browser pass**

Run `npx astro preview` (the production build) and check at 1440 px, 390 px and 320 px wide:

1. The page fits one screen at 1440 px with no scrolling, and matches the mockup's "Hi-fi tuner" artboards.
2. Readout, hint, footer links and lit lamps are easy to read; nothing glows so much it blurs.
3. `/about/`, `/blog/` and `/tags/` look exactly as before, with the header and footer, in both light and dark; the header wordmark leads back to `/`, which is dark either way.
4. With JavaScript disabled, the three links work and nothing looks broken.
5. VoiceOver: the station nav, the slider, the listen lamp and the readout announcements make sense on their own.

- [ ] **Step 6: Commit**

```bash
git add src/data/stations.json
git commit -m "Add the curated stations to the homepage tuner"
```

---

## Self-review notes

- **Spec coverage.** §1 Files → Tasks 1–5. §2 Page, palette, type, readout content, mobile → Task 3. §3 Scale and slots, links, slider, keys (main-only jumps), snapping, lamps, hints, reduced motion, announcements → Tasks 1, 3, 4. §4 stations.json, validation, the listen lamp's states, rules, Media Session → Tasks 2, 5, 6. §5 Integration (home link, llms.txt and sitemap, meta, dark-only theme) → Task 3 Step 6, Task 6 Step 5. §6 Failure handling → Task 3 Step 6 (no JS), Task 5 Step 4 (stream failure), Task 4 `freqAt` reads the box on every event (resizing). §7 Testing → Tasks 1, 2, 4–6.
- **Decided while planning, consistent with the spec.**
  - Only pointer release snaps. Keys move in 0.1 steps without snapping; otherwise stepping off a station inside its radius would snap straight back.
  - A station counts as tuned anywhere inside its capture radius, so Enter and the listen lamp work there, not only on the exact frequency.
  - The slider region covers the numbers and rail but not the station names, so a click on a name always reaches its link.
  - The `aria-live` announcer is separate from the visible readout, so the visible text can follow the drag while screen readers only hear the settled result.
