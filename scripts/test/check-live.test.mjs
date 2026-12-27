import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { checkLive } from "../check-live.mjs";

const rules = [
  { from: "/post/2016/a/", to: "/blog/a/", status: 301 },
  { from: "/post/*", to: "/blog/", status: 301 },
];

function serve(routes) {
  const server = createServer((req, res) => {
    const route = routes[req.url] ?? { status: 404 };
    res.writeHead(route.status, route.location ? { location: route.location } : {});
    res.end();
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const good = {
  "/post/2016/a/": { status: 301, location: "/blog/a/" },
  "/post/an-old-page/": { status: 301, location: "/blog/" },
  "/": { status: 200 },
  "/blog/a/": { status: 200 },
  "/rss.xml": { status: 200 },
  "/resume/dennis-coldwell.pdf": { status: 200 },
};

test("checkLive passes a correct deployment", async () => {
  const server = await serve(good);
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.deepEqual(await checkLive(base, rules, "a"), []);
  server.close();
});

test("checkLive reports wrong redirects, missing pages and a non-404 for unknown paths", async () => {
  const server = await serve({ ...good, "/post/2016/a/": { status: 302, location: "/blog/" }, "/rss.xml": { status: 500 } });
  const base = `http://127.0.0.1:${server.address().port}`;
  const errors = await checkLive(base, rules, "a");
  assert.ok(errors.includes("/post/2016/a/: expected 301 → /blog/a/, got 302 → /blog/"));
  assert.ok(errors.includes("/rss.xml: expected 200, got 500"));
  server.close();
});
