# Radio Dial Homepage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the template homepage with a bespoke radio-tuner router: three link stations (Writing, Topics, About) on a flat frequency scale, a playable needle, and a hidden band of curated live streams.

**Architecture:** `src/pages/index.astro` renders the dial as semantic HTML (a `<nav>` of three real links) inside `Base.astro` with a new `bare` prop that drops the site header and footer. A DOM-free `tuning.ts` holds all the arithmetic and is unit tested with `node --test`; `radio.ts` wires pointer, keyboard, wheel and link events to it; `player.ts` owns the single `<audio>` element for the hidden band. Station data comes from `src/data/stations.json`, validated at build time by `stations.ts`.

**Tech Stack:** Astro 7 (static output), vanilla TypeScript in an Astro `<script>`, CSS with the existing Almanac tokens, `node --test` (Node 26 runs `.ts` imports natively via type stripping).

**Spec:** `docs/superpowers/specs/2026-12-29-radio-homepage-design.md`

## Global Constraints

- No new dependencies. No UI framework, no canvas for the main UI.
- Only `/` changes. Every other page must render exactly as before (`bare` defaults to `false`).
- Colours, fonts, spacing and motion come only from the custom properties in `src/styles/tokens.css`. No new colour values.
- Flat and graphic: no bevels, gradients, knobs, wood or chrome.
- Scale is 88.0–108.0 MHz. Main stations: 88.1 Writing, 94.7 Topics, 101.3 About. Capture radius ±0.4 MHz. Hidden band streams sit between 103.5 and 107.5.
- No sound without a press of ▶. No autoplay, no audio static, no sound effects. No request to any stream until ▶ is pressed.
- Stream and site URLs must be `https://`. 1 to 8 stations.
- Every interactive target is at least 44×44 px.
- `prefers-reduced-motion: reduce`: no needle glide, no static animation.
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
| `src/pages/index.astro` | Homepage: builds station data, call sign, footer line |
| `src/components/radio/Dial.astro` | Scale, ticks, station links, needle, static layer |
| `src/components/radio/Readout.astro` | "Now tuned" line, hint, player controls, screen-reader announcer |
| `src/components/radio/radio.ts` | Playable layer: events → `tuning.ts` → DOM |
| `src/components/radio/player.ts` | `<audio>` lifecycle for the hidden band |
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
  - `MIN_FREQ = 88`, `MAX_FREQ = 108`, `STEP = 0.1`, `CAPTURE = 0.4`, `HIDDEN_BAND = { start: 103.5, end: 107.5 }`
  - `interface Tunable { freq: number }`
  - `interface DialStation extends Tunable { id: string; kind: "main" | "hidden"; label: string; nowPlaying: string; href?: string; place?: string; site?: string; stream?: string }`
  - `roundFreq(freq: number): number`, `clampFreq(freq: number): number`
  - `freqToRatio(freq: number): number`, `ratioToFreq(ratio: number): number`
  - `nearest<T extends Tunable>(stations: readonly T[], freq: number): { station: T; distance: number } | undefined`
  - `signal(distance: number): number` (1 on station → 0 at/after `CAPTURE`)
  - `tunedTo<T extends Tunable>(stations: readonly T[], freq: number): T | undefined`
  - `snap(stations: readonly Tunable[], freq: number): number`
  - `keyStep(stations: readonly Tunable[], freq: number, key: string): number | undefined`
  - `hiddenFrequencies(count: number): number[]`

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

const stations = [
  { id: "writing", freq: 88.1 },
  { id: "topics", freq: 94.7 },
  { id: "about", freq: 101.3 },
  { id: "stream-1", freq: 103.5 },
];

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test("frequency and position convert both ways and clamp to the scale", () => {
  assert.equal(freqToRatio(88), 0);
  assert.equal(freqToRatio(108), 1);
  assert.equal(freqToRatio(98), 0.5);
  assert.equal(freqToRatio(80), 0);
  assert.equal(ratioToFreq(0.5), 98);
  assert.equal(ratioToFreq(-1), 88);
  assert.equal(ratioToFreq(2), 108);
  assert.equal(ratioToFreq(freqToRatio(94.7)), 94.7);
  assert.equal(clampFreq(94.66), 94.7);
  assert.equal(clampFreq(88.1 + 0.1), 88.2);
});

test("nearest finds the closest station and its distance", () => {
  const hit = nearest(stations, 95);
  assert.equal(hit.station.id, "topics");
  close(hit.distance, 0.3);
  assert.equal(nearest([], 95), undefined);
});

test("signal is full on the station and gone at the edge of the capture radius", () => {
  assert.equal(signal(0), 1);
  close(signal(0.2), 0.5);
  assert.equal(signal(CAPTURE), 0);
  assert.equal(signal(2), 0);
});

test("tunedTo returns the station only inside its capture radius", () => {
  assert.equal(tunedTo(stations, 88.3).id, "writing");
  assert.equal(tunedTo(stations, 94.3), undefined);
  assert.equal(tunedTo(stations, 91), undefined);
});

test("snap pulls onto a station inside the radius and leaves the needle alone outside it", () => {
  assert.equal(snap(stations, 94.4), 94.7);
  assert.equal(snap(stations, 101.0), 101.3);
  assert.equal(snap(stations, 94.3), 94.3);
  assert.equal(snap(stations, 91), 91);
});

test("keyStep moves by 0.1, jumps between stations and goes to the ends", () => {
  assert.equal(keyStep(stations, 88.1, "ArrowRight"), 88.2);
  assert.equal(keyStep(stations, 88.1, "ArrowUp"), 88.2);
  assert.equal(keyStep(stations, 88.1, "ArrowLeft"), 88);
  assert.equal(keyStep(stations, 88, "ArrowDown"), 88);
  assert.equal(keyStep(stations, 95, "PageUp"), 101.3);
  assert.equal(keyStep(stations, 94.7, "PageUp"), 101.3);
  assert.equal(keyStep(stations, 94.7, "PageDown"), 88.1);
  assert.equal(keyStep(stations, 88.1, "PageDown"), 88.1);
  assert.equal(keyStep(stations, 103.5, "PageUp"), 103.5);
  assert.equal(keyStep(stations, 95, "Home"), 88);
  assert.equal(keyStep(stations, 95, "End"), 108);
  assert.equal(keyStep(stations, 95, "a"), undefined);
});

test("hiddenFrequencies spreads the streams evenly across the hidden band", () => {
  assert.deepEqual(hiddenFrequencies(0), []);
  assert.deepEqual(hiddenFrequencies(1), [105.5]);
  assert.deepEqual(hiddenFrequencies(5), [103.5, 104.5, 105.5, 106.5, 107.5]);
  assert.deepEqual(hiddenFrequencies(8), [103.5, 104.1, 104.6, 105.2, 105.8, 106.4, 106.9, 107.5]);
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
/** The unlabelled stretch at the top of the scale where the curated streams live. */
export const HIDDEN_BAND = { start: 103.5, end: 107.5 } as const;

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

/** Rounding to one decimal also clears float noise such as 88.1 + 0.1 = 88.19999. */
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

/** Where the needle comes to rest when let go: on a station inside its radius, otherwise where it is. */
export function snap(stations: readonly Tunable[], freq: number): number {
  return tunedTo(stations, freq)?.freq ?? clampFreq(freq);
}

/** The frequency a key press moves to, or undefined for keys the tuner ignores. */
export function keyStep(stations: readonly Tunable[], freq: number, key: string): number | undefined {
  const freqs = stations.map((station) => station.freq);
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
  if (count < 1) return [];
  if (count === 1) return [roundFreq((HIDDEN_BAND.start + HIDDEN_BAND.end) / 2)];
  const gap = (HIDDEN_BAND.end - HIDDEN_BAND.start) / (count - 1);
  return Array.from({ length: count }, (_, index) => roundFreq(HIDDEN_BAND.start + index * gap));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test scripts/test/tuning.test.mjs`
Expected: PASS, 7 tests, 0 failures.

Then run the whole suite: `npm test`
Expected: PASS (the existing check-* tests still pass and the new file is picked up by the `scripts/test/*.test.mjs` glob).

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

### Task 3: Bare layout and the static homepage

The homepage renders and every link works with JavaScript off. No interaction yet.

**Files:**
- Modify: `src/layouts/Base.astro` (Props interface, destructuring, `<body>`)
- Create: `src/pages/index.astro`
- Create: `src/components/radio/Dial.astro`
- Create: `src/components/radio/Readout.astro`
- Delete: `src/content/pages/index.md`

**Interfaces:**
- Consumes: `DialStation`, `MIN_FREQ`, `MAX_FREQ`, `freqToRatio`, `hiddenFrequencies` from `tuning.ts` (Task 1); `validateStations` (Task 2); `getPosts`, `postsByTag` from `src/lib/blog.ts`; `plain`, `site`, `withBase` from `src/lib/site.ts`.
- Produces (used by Tasks 4–5), as DOM hooks:
  - `[data-dial]` with `data-stations` (JSON `DialStation[]`) and `data-initial` (number). Sets CSS vars `--pos` (0–1) and `--static` (0–1).
  - `[data-track]`: the pointer area; positions are ratios of its width.
  - `[data-needle]`: the needle (becomes the slider in Task 4).
  - `[data-static]`: the static overlay.
  - `a[data-station="<id>"]`: main station links; class `is-tuned` marks the tuned one.
  - `[data-readout-tag]`, `[data-readout-text]`, `[data-readout-hint]`, `[data-announce]`, `[data-player]`, `button[data-play]`, `a[data-site]`.
  - `[data-on-air]` (in `index.astro`), hidden until a stream plays.
  - Classes JS toggles on `[data-dial]`: `is-dragging`, `is-on-air`.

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

In `<body>`, replace:

```astro
    <Header />
```

with:

```astro
    {!bare && <Header />}
```

and replace:

```astro
    <Footer />
```

with:

```astro
    {!bare && <Footer />}
```

- [ ] **Step 2: Create `src/components/radio/Readout.astro`**

```astro
---
// The line under the dial: what the needle is tuned to, and on a hidden
// station the player. radio.ts rewrites it as the needle moves; the
// announcer carries the settled result to screen readers, so dragging
// doesn't read out every step.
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
  <p class="readout__hint" data-readout-hint hidden>↵ / tap the station to go</p>
  <div class="readout__player" data-player hidden>
    <button class="button" type="button" data-play>▶ Tune in</button>
    <a class="readout__site" data-site href="https://example.com" target="_blank" rel="noopener">station site ↗</a>
  </div>
  <p class="visually-hidden" data-announce aria-live="polite"></p>
</div>

<style>
  .readout {
    min-block-size: 7rem;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: var(--space-xs);
    text-align: center;
    font-family: var(--font-mono);
    font-size: var(--step--1);
  }

  .readout__line {
    max-inline-size: var(--measure);
    margin: 0;
  }

  .readout__tag {
    margin-inline-end: var(--space-xs);
    color: var(--color-text-muted);
    letter-spacing: var(--tracking-caps);
    text-transform: uppercase;
  }

  .readout__hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--step--2);
  }

  .readout__player {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-s);
  }

  .readout__player[hidden],
  .readout__hint[hidden] {
    display: none;
  }

  .readout__player .button {
    min-block-size: 44px;
    min-inline-size: 8rem;
  }

  .readout__site {
    color: var(--color-text-muted);
  }
</style>
```

- [ ] **Step 3: Create `src/components/radio/Dial.astro`**

```astro
---
// The tuning scale. Without JavaScript it is three links on a printed scale;
// radio.ts makes the needle a slider and opens up the hidden band at the top
// end, whose ticks are drawn but never labelled.
import Readout from "./Readout.astro";
import { MIN_FREQ, MAX_FREQ, freqToRatio, type DialStation } from "./tuning";

interface Props {
  stations: DialStation[];
  initial: number;
}

const { stations, initial } = Astro.props;
const main = stations.filter((station) => station.kind === "main");
const start = main.find((station) => station.freq === initial) ?? main[0];
const ticks = Array.from({ length: (MAX_FREQ - MIN_FREQ) * 2 + 1 }, (_, index) => MIN_FREQ + index / 2);
const numbered = new Set([88, 92, 96, 100]);
---

<div class="dial" data-dial data-stations={JSON.stringify(stations)} data-initial={initial} style={`--pos: ${freqToRatio(initial)}; --static: 0`}>
  <div class="dial__track" data-track>
    <nav class="dial__stations" aria-label="Sections">
      {
        main.map((station) => (
          <a class:list={["dial__station", { "is-tuned": station === start }]} href={station.href} data-station={station.id} style={`--at: ${freqToRatio(station.freq)}`}>
            <span class="dial__freq">{station.freq.toFixed(1)}</span>
            <span class="dial__label">{station.label}</span>
          </a>
        ))
      }
    </nav>
    <div class="dial__scale" aria-hidden="true">
      {
        ticks.map((freq) => (
          <span class:list={["dial__tick", { "dial__tick--major": freq % 2 === 0, "dial__tick--band": freq >= 103 }]} style={`--at: ${freqToRatio(freq)}`}>
            {numbered.has(freq) && <span class="dial__number">{freq}</span>}
          </span>
        ))
      }
      <span class="dial__tick dial__tick--end" style="--at: 1"><span class="dial__number">108</span></span>
    </div>
    <div class="dial__static" data-static aria-hidden="true"></div>
    <div class="dial__needle" data-needle aria-hidden="true"></div>
  </div>
  <Readout station={start} />
</div>

<style>
  .dial {
    inline-size: 100%;
  }

  .dial__track {
    position: relative;
    block-size: 9rem;
    margin-inline: var(--space-xl);
    touch-action: pan-y;
    user-select: none;
  }

  .dial__stations {
    position: absolute;
    inset: 0 0 auto;
    block-size: 4.5rem;
  }

  .dial__station {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: calc(var(--at) * 100%);
    translate: -50% 0;
    display: grid;
    justify-items: center;
    min-inline-size: 44px;
    min-block-size: 44px;
    padding: var(--space-3xs) var(--space-xs);
    color: var(--color-text);
    text-decoration: none;
    border-radius: var(--radius-s);
  }

  .dial__freq {
    font-family: var(--font-mono);
    font-size: var(--step--2);
    color: var(--color-text-muted);
  }

  .dial__label {
    font-family: var(--font-display);
    font-size: var(--step-2);
    line-height: var(--leading-tight);
    transition: color var(--duration-fast) var(--ease-out);
  }

  .dial__station:hover .dial__label,
  .dial__station.is-tuned .dial__label {
    color: var(--color-accent);
  }

  .dial__scale {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 5rem;
    block-size: 1rem;
    border-block-start: var(--rule-width) solid var(--color-border-strong);
  }

  .dial__tick {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: calc(var(--at) * 100%);
    inline-size: var(--rule-width);
    block-size: 0.5rem;
    translate: -50% 0;
    background: var(--color-border-strong);
  }

  .dial__tick--major,
  .dial__tick--end {
    block-size: 1rem;
    background: var(--color-text-muted);
  }

  .dial__tick--band {
    background: var(--color-border);
  }

  .dial__number {
    position: absolute;
    inset-block-start: 1.25rem;
    inset-inline-start: 50%;
    translate: -50% 0;
    font-family: var(--font-mono);
    font-size: var(--step--2);
    color: var(--color-text-muted);
  }

  .dial__static {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: var(--color-text);
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    mask-size: 160px 160px;
    opacity: calc(var(--static) * 0.35);
    transition: opacity var(--duration-fast) var(--ease-out);
    animation: dial-hiss 0.5s steps(5) infinite;
  }

  @keyframes dial-hiss {
    to {
      mask-position: 160px 80px;
    }
  }

  .dial__needle {
    position: absolute;
    inset-block: 0;
    inset-inline-start: calc(var(--pos) * 100%);
    inline-size: var(--rule-width);
    translate: -50% 0;
    background: var(--color-accent);
    pointer-events: none;
    transition: inset-inline-start var(--duration) var(--ease-out), box-shadow var(--duration) var(--ease-out);
  }

  /* A finger-sized grip around a 2px line, over the scale only: above it
     the needle sits on the tuned station's link, and a click there must
     reach the link. */
  .dial__needle::before {
    content: "";
    position: absolute;
    inset-block: 4.5rem 0;
    inset-inline: -22px;
    pointer-events: auto;
  }

  .dial__needle[role="slider"] {
    cursor: ew-resize;
  }

  .dial__needle:focus-visible {
    outline: var(--rule-width) solid var(--color-accent);
    outline-offset: 6px;
  }

  .dial.is-dragging .dial__needle {
    transition: none;
  }

  .dial.is-on-air .dial__needle {
    box-shadow: 0 0 0.75rem var(--color-accent);
  }

  @media (max-width: 30rem) {
    .dial__track {
      margin-inline: var(--space-l);
    }

    .dial__label {
      font-size: var(--step-0);
    }
  }

  /* Too narrow for three labels in a row: Topics drops below the scale, and
     the scale numbers give way to it. */
  @media (max-width: 22rem) {
    .dial__station[data-station="topics"] {
      inset-block-start: 6.5rem;
    }

    .dial__number {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dial__needle,
    .dial__static,
    .dial__label {
      transition: none;
    }

    .dial__static {
      animation: none;
    }
  }
</style>
```

- [ ] **Step 4: Create `src/pages/index.astro`**

```astro
---
// The home page: a radio tuner that routes to the rest of the site. The three
// stations are plain links; radio.ts adds the playable dial and the hidden
// band of streams in src/data/stations.json.
// Design: docs/superpowers/specs/2026-12-29-radio-homepage-design.md
import { getEntry } from "astro:content";
import Base from "../layouts/Base.astro";
import Dial from "../components/radio/Dial.astro";
import ThemeToggle from "../components/ThemeToggle.astro";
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
    freq: 88.1,
    label: "Writing",
    href: withBase("/blog/"),
    nowPlaying: posts[0] ? `“${plain(posts[0].data.title)}”` : "New writing soon.",
  },
  { id: "topics", kind: "main", freq: 94.7, label: "Topics", href: withBase("/tags/"), nowPlaying: topTags.join(" · ") },
  { id: "about", kind: "main", freq: 101.3, label: "About", href: withBase("/about/"), nowPlaying: aboutLine },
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
      <p class="radio__id">
        KDEN · Berkeley, CA
        <span class="radio__on-air" data-on-air hidden>On air</span>
      </p>
      <p class="radio__tagline">{site.tagline}</p>
    </header>

    <Dial stations={[...main, ...hidden]} initial={88.1} />

    <footer class="radio__footer">
      <nav aria-label="More">
        <ul class="radio__more">
          {more.map((link) => <li><a href={withBase(link.href)}>{link.label}</a></li>)}
        </ul>
      </nav>
      <ThemeToggle />
    </footer>
  </div>
</Base>

<style>
  .radio {
    min-block-size: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr auto;
    align-items: center;
    gap: var(--space-xl);
    inline-size: min(100% - 2 * var(--page-margin), var(--container));
    margin-inline: auto;
    padding-block: var(--space-xl) var(--space-l);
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
    font-size: var(--step-7);
    font-weight: var(--weight-display);
    letter-spacing: var(--tracking-display);
    line-height: var(--leading-tight);
  }

  .radio__id {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    margin: 0;
    font-family: var(--font-mono);
    font-size: var(--step--1);
    color: var(--color-text-muted);
    letter-spacing: var(--tracking-caps);
    text-transform: uppercase;
  }

  .radio__on-air {
    padding: var(--space-3xs) var(--space-2xs);
    border-radius: var(--radius-s);
    background: var(--color-accent);
    color: var(--color-accent-contrast);
  }

  .radio__on-air[hidden] {
    display: none;
  }

  .radio__tagline {
    margin: 0;
    font-family: var(--font-text);
    font-style: italic;
    font-size: var(--step-1);
  }

  .radio__footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-s);
    font-size: var(--step--1);
  }

  .radio__more {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-s);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .radio__more a {
    display: inline-block;
    min-block-size: 44px;
    padding-block: var(--space-2xs);
    color: var(--color-text-muted);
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
grep -c 'data-station=' dist/index.html
grep -o '<header class="site-header' dist/index.html | wc -l
grep -c 'class="site-header' dist/about/index.html
grep -n 'www.dencold.com/' dist/llms.txt | head -3
grep -c '<loc>https://www.dencold.com/</loc>' dist/sitemap.xml
```
Expected: `3` station links; `0` site headers on the homepage; at least `1` on `/about/`; `llms.txt` lists the home page; the sitemap has `1` entry for `/`. If either of the last two is missing, read `src/galley/visibility/site.js` (`planSite`, which finds pages from rendered HTML) and fix it there before going on.

Run: `npx astro preview`, open `http://localhost:4321/` with JavaScript disabled in the browser's dev tools. Expected: call sign, scale, three working links, readout showing Writing and the latest post title, footer line, and a needle resting on 88.1.

- [ ] **Step 7: Run the full check**

Run: `npm run check`
Expected: PASS (tests, contrast, astro check, build, links, redirects).

- [ ] **Step 8: Commit**

```bash
git add src/layouts/Base.astro src/pages/index.astro src/components/radio/Dial.astro src/components/radio/Readout.astro
git commit -m "Add the radio dial homepage in place of the template one"
```

---

### Task 4: Playable dial

**Files:**
- Create: `src/components/radio/radio.ts`
- Modify: `src/components/radio/Dial.astro` (add a `<script>` after the root `</div>`)

**Interfaces:**
- Consumes: from `tuning.ts`: `STEP`, `clampFreq`, `freqToRatio`, `keyStep`, `nearest`, `ratioToFreq`, `signal`, `snap`, `tunedTo`, `DialStation`. DOM hooks from Task 3.
- Produces: `initRadio(): void`. Task 5 adds the player into this file. Internal functions that Task 5 changes: `render(station?: DialStation)` and `tune(next: number, options: { announce: boolean })`.

- [ ] **Step 1: Create `src/components/radio/radio.ts`**

```ts
// The playable layer of the home page dial. The needle becomes a slider you
// can drag, scroll or key along the scale; letting go near a station snaps
// onto it. Tuning never navigates: the station links in Dial.astro do that,
// and they work without any of this.
import { STEP, clampFreq, freqToRatio, keyStep, nearest, ratioToFreq, signal, snap, tunedTo, type DialStation } from "./tuning";

/** How long input has to pause before the readout is announced. */
const SETTLE_MS = 250;
/** Pixels of wheel or trackpad travel per 0.1 MHz. */
const WHEEL_PX = 24;

const required = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`radio: missing ${selector}`);
  return element;
};

export function initRadio(): void {
  const dial = document.querySelector<HTMLElement>("[data-dial]");
  if (!dial) return;

  const stations: DialStation[] = JSON.parse(dial.dataset.stations ?? "[]");
  const track = required<HTMLElement>(dial, "[data-track]");
  const needle = required<HTMLElement>(dial, "[data-needle]");
  const readoutTag = required<HTMLElement>(dial, "[data-readout-tag]");
  const readoutText = required<HTMLElement>(dial, "[data-readout-text]");
  const hint = required<HTMLElement>(dial, "[data-readout-hint]");
  const announcer = required<HTMLElement>(dial, "[data-announce]");
  const playerBox = required<HTMLElement>(dial, "[data-player]");
  const links = new Map([...dial.querySelectorAll<HTMLAnchorElement>("a[data-station]")].map((link) => [link.dataset.station ?? "", link]));

  let freq = clampFreq(Number(dial.dataset.initial ?? 88));
  let tuned: DialStation | undefined;
  let rendered = false;
  let dragging = false;
  let wheelTravel = 0;
  let settleTimer: number | undefined;

  needle.removeAttribute("aria-hidden");
  needle.setAttribute("role", "slider");
  needle.setAttribute("aria-label", "Tuner");
  needle.setAttribute("aria-valuemin", "88");
  needle.setAttribute("aria-valuemax", "108");
  needle.tabIndex = 0;

  function render(station: DialStation | undefined): void {
    hint.hidden = station?.kind !== "main";
    playerBox.hidden = station?.kind !== "hidden";
    if (!station) {
      readoutTag.textContent = "Searching";
      readoutText.textContent = `${freq.toFixed(1)} · · · static · · ·`;
      return;
    }
    readoutTag.textContent = "Now tuned";
    readoutText.textContent =
      station.kind === "main"
        ? `${station.freq.toFixed(1)} ${station.label} — ${station.nowPlaying}`
        : `${station.freq.toFixed(1)} · you found something: ${station.label}, ${station.place} — ${station.nowPlaying}`;
  }

  function tune(next: number, { announce }: { announce: boolean }): void {
    freq = clampFreq(next);
    const hit = nearest(stations, freq);
    const station = tunedTo(stations, freq);

    dial.style.setProperty("--pos", String(freqToRatio(freq)));
    dial.style.setProperty("--static", String(1 - (hit ? signal(hit.distance) : 0)));
    for (const [id, link] of links) link.classList.toggle("is-tuned", id === station?.id);

    needle.setAttribute("aria-valuenow", freq.toFixed(1));
    needle.setAttribute("aria-valuetext", `${freq.toFixed(1)}, ${station ? station.label : "static"}`);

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
    const box = track.getBoundingClientRect();
    return ratioToFreq((clientX - box.left) / box.width);
  };

  track.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target as Element).closest("a")) return;
    event.preventDefault();
    dragging = true;
    dial.classList.add("is-dragging");
    track.setPointerCapture(event.pointerId);
    needle.focus({ preventScroll: true });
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

  needle.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      if (tuned?.kind === "main" && tuned.href) window.location.assign(tuned.href);
      return;
    }
    const next = keyStep(stations, freq, event.key);
    if (next === undefined) return;
    event.preventDefault();
    tune(next, { announce: false });
    settleSoon();
  });

  dial.addEventListener(
    "wheel",
    (event) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;
      event.preventDefault();
      wheelTravel += delta;
      const steps = Math.trunc(wheelTravel / WHEEL_PX);
      if (steps === 0) return;
      wheelTravel -= steps * WHEEL_PX;
      tune(freq + steps * STEP, { announce: false });
      settleSoon();
    },
    { passive: false },
  );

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

In `src/components/radio/Dial.astro`, between the closing `</div>` of `.dial` and `<style>`, add:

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

Run `npx astro dev` and open `http://localhost:4321/` at desktop width. Check each item and fix anything that fails before committing:

1. Hover over Topics: the needle glides to 94.7 and the readout shows the top tags. Clicking goes to `/tags/`.
2. Tab into the page: focusing each station link moves the needle. Tab on to the needle: a visible focus ring.
3. With the needle focused: → moves 0.1; PageUp/PageDown jump 88.1 → 94.7 → 101.3 → 103.5 → …; Home/End go to 88.0/108.0; Enter on a main station navigates there.
4. Drag from 90 to 94.4 and let go: the needle snaps to 94.7; static fades in between stations and is gone on a station.
5. Let go at 98.0: the needle stays at 98.0 and the readout says `Searching 98.0 · · · static · · ·`.
6. Scroll the wheel or swipe on a trackpad over the dial: it tunes, and the page does not scroll.
7. Tune to 103.5: the readout says "you found something" with a placeholder name, and the ▶ Tune in button shows (it does nothing until Task 5).
8. Dev tools → Rendering → emulate `prefers-reduced-motion: reduce`: the needle jumps, and the static stays still.
9. Resize to 375px and 320px wide (device toolbar): stations don't overlap, dragging works with touch emulation, and at 320px Topics sits below the scale.
10. macOS VoiceOver (⌘F5) on the needle: it reads "Tuner, slider, 88.1, Writing"; after arrow keys settle it reads the readout line once.

- [ ] **Step 5: Commit**

```bash
git add src/components/radio/radio.ts src/components/radio/Dial.astro
git commit -m "Make the homepage dial playable"
```

---

### Task 5: Hidden band playback

**Files:**
- Create: `src/components/radio/player.ts`
- Modify: `src/components/radio/radio.ts`

**Interfaces:**
- Consumes: `DialStation` from `tuning.ts`; `render` and `tune` in `radio.ts` (Task 4).
- Produces:
  - `type PlayerState = "idle" | "connecting" | "playing" | "error"`
  - `interface Player { readonly state: PlayerState; readonly station: DialStation | undefined; play(station: DialStation): void; stop(): void }`
  - `createPlayer(onChange: (state: PlayerState) => void): Player`

- [ ] **Step 1: Create `src/components/radio/player.ts`**

```ts
// One <audio> element shared by the hidden band's streams. Nothing is fetched
// until play(), and stop() unloads the stream, so a phone stops spending data
// as soon as the needle moves off.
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

- [ ] **Step 2: Wire the player into `radio.ts`**

Change the imports at the top of `src/components/radio/radio.ts` to:

```ts
import { STEP, clampFreq, freqToRatio, keyStep, nearest, ratioToFreq, signal, snap, tunedTo, type DialStation } from "./tuning";
import { createPlayer, type PlayerState } from "./player";
```

After the line `const playerBox = required<HTMLElement>(dial, "[data-player]");` add:

```ts
  const playButton = required<HTMLButtonElement>(dial, "button[data-play]");
  const siteLink = required<HTMLAnchorElement>(dial, "a[data-site]");
  const onAir = document.querySelector<HTMLElement>("[data-on-air]");
```

After the `needle.tabIndex = 0;` line add:

```ts
  const player = createPlayer(showPlayer);

  function showPlayer(state: PlayerState): void {
    playButton.textContent = state === "connecting" ? "tuning in…" : state === "playing" ? "■ Stop" : "▶ Tune in";
    dial.classList.toggle("is-on-air", state === "playing");
    if (onAir) onAir.hidden = state !== "playing";
    if (state === "error" && tuned?.kind === "hidden" && tuned.site) {
      readoutText.textContent = `off the air right now — listen at ${new URL(tuned.site).host} ↗`;
      announcer.textContent = readoutText.textContent;
    }
  }

  playButton.addEventListener("click", () => {
    if (player.state === "connecting" || player.state === "playing") player.stop();
    else if (tuned?.kind === "hidden") player.play(tuned);
  });
```

In `render`, replace the final statement (the `readoutText.textContent = station.kind === "main" ? … : …;` assignment) with:

```ts
  readoutText.textContent =
    station.kind === "main"
      ? `${station.freq.toFixed(1)} ${station.label} — ${station.nowPlaying}`
      : `${station.freq.toFixed(1)} · you found something: ${station.label}, ${station.place} — ${station.nowPlaying}`;
  if (station.kind === "hidden" && station.site) {
    siteLink.href = station.site;
    siteLink.textContent = `${new URL(station.site).host} ↗`;
    // Arriving on a station after a failed one starts fresh, with ▶ showing.
    if (player.state === "error") player.stop();
    else showPlayer(player.state);
  }
```

In `tune`, after the `for (const [id, link] of links) …` line, add:

```ts
    // Moving off a playing station turns it off, like a real radio.
    if (player.station && player.station.id !== station?.id) player.stop();
```

- [ ] **Step 3: Type check and build**

Run: `npx astro check && npx astro build`
Expected: 0 errors; build succeeds.

- [ ] **Step 4: Verify the failure path with the placeholders**

Run `npx astro dev`, open `http://localhost:4321/`, and open dev tools → Network.

1. Load the page and tune around the main stations: no requests to `example.com`.
2. Tune to 103.5 and press ▶ Tune in: the button reads `tuning in…`, a request to `example.com/placeholder-1.mp3` appears, then the readout says `off the air right now — listen at example.com ↗` and the button goes back to ▶ Tune in. No uncaught errors in the console.
3. Tune off and back to 103.5: the normal "you found something" line returns with ▶.

- [ ] **Step 5: Verify the playing path with a real stream (local only, do not commit)**

Temporarily set the first entry's `stream` in `src/data/stations.json` to `https://ice1.somafm.com/groovesalad-128-mp3`. In the dev server:

1. Tune to 103.5, press ▶: sound starts within a few seconds; the button reads `■ Stop`; the needle glows; `ON AIR` shows beside the call sign.
2. Press ■ Stop: sound stops, the glow and `ON AIR` disappear, and the Network panel shows the stream connection closed.
3. Press ▶ again, then drag the needle to 104.5: sound stops at once and 104.5 shows its own ▶.
4. Press ▶, then hover a main station link so the needle glides away: sound stops.
5. With sound playing, check the macOS Now Playing menu-bar item: it shows the station name and place.
6. Reload the page: no sound until ▶ is pressed.

Then restore the file: `git checkout src/data/stations.json`.

- [ ] **Step 6: Commit**

```bash
git add src/components/radio/player.ts src/components/radio/radio.ts
git commit -m "Play the hidden band's streams on the homepage dial"
```

---

### Task 6: Real stations and final verification

**Blocked on Dennis:** needs the curated list (name, HTTPS stream URL, station site, place, note for each, about 5).

**Files:**
- Modify: `src/data/stations.json`

**Interfaces:**
- Consumes: `validateStations` (Task 2), the full page (Tasks 3–5).
- Produces: the shippable branch.

- [ ] **Step 1: Replace the placeholders**

Write Dennis's entries into `src/data/stations.json` in the order he gives them, using the same five fields as the placeholders. Any entry whose stream is only `http://` goes back to Dennis for an HTTPS address; don't drop or rewrite it silently.

- [ ] **Step 2: Confirm the build accepts the list**

Run: `npx astro build`
Expected: success. A validation error names the file and the station number: fix that entry.

- [ ] **Step 3: Play every station**

Run `npx astro dev`. Use PageUp from 101.3 to step through each hidden station, press ▶, confirm it plays within 10 seconds, then press ■ Stop. Note any that go "off the air" and report them to Dennis with the stream URL rather than removing them.

- [ ] **Step 4: Full check**

Run: `npm run check`
Expected: PASS (tests, contrast, astro check, build, links, redirects).

- [ ] **Step 5: Final browser pass**

Run `npx astro preview` (the production build) and check at 1440px, 375px and 320px wide, in light and dark (the footer toggle):

1. The page fits one screen at 1440px with no scrolling.
2. Text is readable in both themes: readout, muted scale numbers, `ON AIR` mark.
3. `/about/`, `/blog/` and `/tags/` look exactly as before, with the header and footer; the header wordmark leads back to `/`.
4. With JavaScript disabled, the three links work and nothing looks broken.
5. VoiceOver: the station nav, the slider and the readout announcements make sense on their own.

- [ ] **Step 6: Commit**

```bash
git add src/data/stations.json
git commit -m "Add the curated stations to the homepage's hidden band"
```

---

## Self-review notes

- **Spec coverage.** §1 Files → Tasks 1–5. §2 Layout, readout content, mobile, look → Task 3. §3 Scale, links, slider, keys, wheel, snapping, static, reduced motion, announcements → Tasks 1, 3, 4. §4 stations.json, validation, playback states, rules, Media Session → Tasks 2, 5, 6. §5 Integration (home link, llms.txt and sitemap, meta, theme) → Task 3 Step 6, Task 6 Step 5. §6 Failure handling → Task 3 Step 6 (no JS), Task 5 Step 4 (stream failure), Task 4 `freqAt` reads the box on every event (resizing). §7 Testing → Tasks 1, 2, 4–6.
- **Decided while planning, consistent with the spec.**
  - Only pointer release snaps. Keys and the wheel move in 0.1 steps without snapping; otherwise stepping off a station inside its radius would snap straight back.
  - A station counts as tuned anywhere inside its capture radius, so Enter and ▶ work there, not only on the exact frequency.
  - The `aria-live` announcer is separate from the visible readout, so the visible text can follow the drag while screen readers only hear the settled result.
