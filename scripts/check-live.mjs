#!/usr/bin/env node
// Checks a deployment over HTTP: npm run check:live -- https://dencold-dot-com.<account>.workers.dev
// Every redirect in public/_redirects returns 301 to its target, the main
// pages return 200, and an unknown address returns 404.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseRedirects } from "./check-redirects.mjs";

async function probe(base, path, fetchImpl) {
  const response = await fetchImpl(new URL(path, base), { redirect: "manual" });
  const location = response.headers.get("location");
  return { status: response.status, location: location ? new URL(location, base).pathname : null };
}

export async function checkLive(base, rules, samplePost, fetchImpl = fetch) {
  const errors = [];
  for (const { from, to } of rules) {
    const path = from.endsWith("*") ? `${from.slice(0, -1)}an-old-page/` : from;
    const { status, location } = await probe(base, path, fetchImpl);
    if (status !== 301 || location !== to) errors.push(`${path}: expected 301 → ${to}, got ${status} → ${location}`);
  }
  for (const path of ["/", `/blog/${samplePost}/`, "/rss.xml", "/resume/dennis-coldwell.pdf"]) {
    const { status } = await probe(base, path, fetchImpl);
    if (status !== 200) errors.push(`${path}: expected 200, got ${status}`);
  }
  const missing = `/no-such-page-${Date.now()}/`;
  const { status } = await probe(base, missing, fetchImpl);
  if (status !== 404) errors.push(`${missing}: expected 404, got ${status}`);
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  if (!base) {
    console.error("Usage: npm run check:live -- <base URL>");
    process.exit(1);
  }
  const rules = parseRedirects(readFileSync("public/_redirects", "utf8"));
  const samplePost = readdirSync("src/content/blog").find((name) => name.endsWith(".md")).replace(/\.md$/, "");
  const errors = await checkLive(base, rules, samplePost);
  for (const error of errors) console.error(error);
  console.log(errors.length ? `${errors.length} problems at ${base}.` : `${base}: redirects and pages OK.`);
  process.exit(errors.length ? 1 : 0);
}
