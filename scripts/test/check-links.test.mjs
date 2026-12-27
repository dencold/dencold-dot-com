import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveInDist } from "../lib/dist.mjs";
import { extractLinks, checkLinks } from "../check-links.mjs";

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "dist-"));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  return dir;
}

test("resolveInDist finds files, directory indexes and .html pages", () => {
  const dir = fixture({ "index.html": "", "blog/a/index.html": "", "404.html": "", "rss.xml": "" });
  assert.ok(resolveInDist(dir, "/"));
  assert.ok(resolveInDist(dir, "/blog/a/"));
  assert.ok(resolveInDist(dir, "/blog/a"));
  assert.ok(resolveInDist(dir, "/404"));
  assert.ok(resolveInDist(dir, "/rss.xml?x=1#top"));
  assert.equal(resolveInDist(dir, "/blog/missing/"), null);
  assert.equal(resolveInDist(dir, "/blog/"), null);
});

test("extractLinks returns internal href, src and srcset URLs only", () => {
  const html = `<a href="/blog/a/">a</a><a href="https://x.com/">x</a><a href="//cdn.example/x">c</a>
    <img src="/images/a.webp" srcset="/images/a-800.webp 800w, /images/a.webp 1600w">
    <a href='#top'>t</a><a href="mailto:a@b.c">m</a>`;
  assert.deepEqual(extractLinks(html).sort(), ["/blog/a/", "/images/a-800.webp", "/images/a.webp", "/images/a.webp"].sort());
});

test("checkLinks reports each broken internal link with its page", () => {
  const dir = fixture({
    "index.html": `<a href="/blog/a/">ok</a><a href="/gone/">bad</a>`,
    "blog/a/index.html": `<img src="/images/missing.webp">`,
  });
  assert.deepEqual(checkLinks(dir), [
    { page: "/blog/a/index.html", url: "/images/missing.webp" },
    { page: "/index.html", url: "/gone/" },
  ]);
});
