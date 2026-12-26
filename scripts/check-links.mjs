#!/usr/bin/env node
// Fails when a built page links to a page, image or file that isn't in dist/.
// External links aren't checked: old posts link to sites that have since moved.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveInDist } from "./lib/dist.mjs";

const isInternal = (url) => url.startsWith("/") && !url.startsWith("//");

export function findHtmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) => join(entry.parentPath, entry.name));
}

export function extractLinks(html) {
  const urls = [];
  for (const [, , value] of html.matchAll(/\b(?:href|src)\s*=\s*(["'])(.*?)\1/g)) urls.push(value);
  for (const [, , value] of html.matchAll(/\bsrcset\s*=\s*(["'])(.*?)\1/g)) {
    for (const candidate of value.split(",")) urls.push(candidate.trim().split(/\s+/)[0]);
  }
  return urls.filter(isInternal);
}

export function checkLinks(distDir) {
  const broken = [];
  for (const file of findHtmlFiles(distDir).sort()) {
    const page = `/${relative(distDir, file).split(sep).join("/")}`;
    for (const url of extractLinks(readFileSync(file, "utf8"))) {
      if (!resolveInDist(distDir, url)) broken.push({ page, url });
    }
  }
  return broken;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const broken = checkLinks(process.argv[2] ?? "dist");
  for (const { page, url } of broken) console.error(`broken link: ${page} → ${url}`);
  console.log(broken.length ? `${broken.length} broken internal links.` : "Internal links: all OK.");
  process.exit(broken.length ? 1 : 0);
}
