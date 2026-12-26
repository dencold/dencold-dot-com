import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseRedirects, checkRedirects } from "../check-redirects.mjs";

function dist(paths) {
  const dir = mkdtempSync(join(tmpdir(), "dist-"));
  for (const path of paths) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), "");
  }
  return dir;
}

test("parseRedirects skips comments and blank lines", () => {
  const rules = parseRedirects("# old site\n\n/post/2016/a/   /blog/a/   301\n/post/*  /blog/  301\n");
  assert.deepEqual(rules, [
    { from: "/post/2016/a/", to: "/blog/a/", status: 301 },
    { from: "/post/*", to: "/blog/", status: 301 },
  ]);
});

test("checkRedirects passes when targets exist and every post is covered", () => {
  const dir = dist(["blog/index.html", "blog/a/index.html"]);
  const rules = parseRedirects("/post/2016/a/ /blog/a/ 301\n/post/2016/a /blog/a/ 301\n/post/* /blog/ 301\n");
  assert.deepEqual(checkRedirects(rules, dir, ["a"]), []);
});

test("checkRedirects reports missing targets, non-301s and uncovered posts", () => {
  const dir = dist(["blog/index.html", "blog/a/index.html"]);
  const rules = parseRedirects("/post/2016/a/ /blog/a/ 302\n/old/ /gone/ 301\n");
  const errors = checkRedirects(rules, dir, ["a", "b"]);
  assert.ok(errors.includes("/post/2016/a/ → /blog/a/: status 302, expected 301"));
  assert.ok(errors.includes("/old/ → /gone/: target isn't in dist/"));
  assert.ok(errors.includes("post a: no redirect without a trailing slash"));
  assert.ok(errors.includes("post b: no redirect points to /blog/b/"));
});

test("checkRedirects ignores posts that aren't in the list it's given", () => {
  const dir = dist(["blog/index.html", "blog/a/index.html", "blog/new-post/index.html"]);
  const rules = parseRedirects("/post/2016/a/ /blog/a/ 301\n/post/2016/a /blog/a/ 301\n");
  assert.deepEqual(checkRedirects(rules, dir, ["a"]), []);
});
