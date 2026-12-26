import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

/** The file in distDir a request for urlPath would be served from, or null. */
export function resolveInDist(distDir, urlPath) {
  const path = decodeURI(urlPath.split(/[?#]/)[0]);
  const candidates = path.endsWith("/") ? [join(path, "index.html")] : [path, join(path, "index.html"), `${path}.html`];
  for (const candidate of candidates) {
    const file = join(distDir, candidate);
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}
