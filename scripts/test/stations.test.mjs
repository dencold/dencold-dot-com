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

test("rejects addresses that are https in name only", () => {
  assert.throws(() => validateStations([station({ stream: "https://" })]), /"stream" is not a valid address/);
  assert.throws(() => validateStations([station({ site: "https://exa mple.com" })]), /"site" is not a valid address/);
});

test("accepts exactly the maximum number of stations", () => {
  assert.equal(validateStations(Array.from({ length: 8 }, () => station())).length, 8);
});
