#!/usr/bin/env node
// Checks public/_redirects against the built site: every target exists in
// dist/, every rule is a 301, and every migrated post has a redirect from its old
// address, with and without the trailing slash.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolveInDist } from "./lib/dist.mjs";

// Only posts carried over from the old site have old URLs to redirect.
const MIGRATED = [
  "end-of-inheritance-pycon2013",
  "django-caching-with-redis",
  "complete-git-removal",
  "migrating-to-aws-container-registry",
  "hugo-hasper",
  "npm-package-upgrades",
];

export function parseRedirects(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const [from, to, status = "302"] = line.split(/\s+/);
      return { from, to, status: Number(status) };
    });
}

export function checkRedirects(rules, distDir, postSlugs) {
  const errors = [];
  for (const { from, to, status } of rules) {
    if (status !== 301) errors.push(`${from} → ${to}: status ${status}, expected 301`);
    if (!resolveInDist(distDir, to)) errors.push(`${from} → ${to}: target isn't in dist/`);
  }
  for (const slug of postSlugs) {
    const target = `/blog/${slug}/`;
    const sources = rules.filter((rule) => rule.to === target).map((rule) => rule.from);
    if (!sources.length) {
      errors.push(`post ${slug}: no redirect points to ${target}`);
      continue;
    }
    if (!sources.some((from) => from.endsWith("/"))) errors.push(`post ${slug}: no redirect with a trailing slash`);
    if (!sources.some((from) => !from.endsWith("/"))) errors.push(`post ${slug}: no redirect without a trailing slash`);
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rules = parseRedirects(readFileSync("public/_redirects", "utf8"));
  const errors = checkRedirects(rules, "dist", MIGRATED);
  for (const error of errors) console.error(error);
  console.log(errors.length ? `${errors.length} redirect problems.` : `Redirects: ${rules.length} rules OK.`);
  process.exit(errors.length ? 1 : 0);
}
