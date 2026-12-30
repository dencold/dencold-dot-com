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
