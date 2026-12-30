// The curated streams hidden on the home page's tuner, from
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

// An address that merely starts with https:// can still fail to parse, which
// would throw in the browser instead of at build time.
function parseUrl(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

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
      const url = parseUrl(clean[field]);
      if (!url || url.host === "") throw new Error(`${where}: "${field}" is not a valid address.`);
      if (url.protocol !== "https:") throw new Error(`${where}: "${field}" must start with https://.`);
    }
    return clean as unknown as StreamStation;
  });
}
