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
