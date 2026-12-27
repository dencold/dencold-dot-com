# dencold.com Blog Reboot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old Hugo site with an Astro site built on the Sarking starter: six migrated posts, the Almanac look with an A4 purple accent, 301 redirects from the old URLs, and checks that gate Cloudflare Workers Builds deploys.

**Architecture:** A static Astro site, scaffolded from `fictiontribe/galley/starters/astro-blog` and trimmed of Galley CMS tooling, forms and sample content. `dist/` is served by Cloudflare Workers static assets (`wrangler.jsonc`, `public/_redirects`). Four small dependency-free Node scripts (`scripts/check-*.mjs`), unit-tested with `node --test`, check the built site.

**Tech Stack:** Astro 7, Node 26, npm 11, `@fontsource-variable/*` fonts, `sharp` (photo script), `wrangler` (local dev dependency), `@astrojs/check` and `typescript`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-25-blog-reboot-design.md`

## Global Constraints

- Self-contained: no global installs. Every tool a script calls is in `package.json`; run tools as `npm run …` or `npx <tool>` resolving to `node_modules/.bin`.
- Node: `.node-version` = `26`; `package.json` `engines.node` = `>=26`; `packageManager` = `npm@11.21.3`; `package-lock.json` committed.
- Commit messages: imperative mood ("Add x"). **Never** add `Co-Authored-By`, AI-attribution or "Generated with" lines (see `CLAUDE.md`; `.githooks/commit-msg` rejects them).
- Work on branch `blog-reboot`. Don't push or force-push without the user's say-so.
- Canonical URL: `https://www.dencold.com`. Posts at `/blog/<slug>/`.
- Look: Almanac + Fraunces. Accent `oklch(52% 0.24 281)` light / `oklch(76% 0.12 282)` dark. All text colors ≥ 4.5:1 against their background, all accent values inside sRGB.
- No forms, newsletter, contact, subscribe, privacy pages, consent banner or analytics.
- Tags, exactly: Python, PyCon, Django, Redis, Git, AWS, Docker, Hugo, npm, JavaScript.
- US English in interface labels.
- The old site source is the public repo `https://github.com/dencold/ARCHIVE-dencold-dot-com` (branch `master`). Clone it to a temp folder outside this repo; never copy it in wholesale.

## Deviations from the spec (decided while planning)

1. **Inline screenshots are copied as they are** (PNG) to `public/images/blog/`, not run through `npm run photos`. The photo script always crops to a fixed ratio, which suits covers but would cut screenshots. Sarking supports this: "a path that isn't in images.json is shown as it is." Covers and the avatar still go through `npm run photos`.
2. **Both trailing-slash forms of each old post URL get their own redirect line**, rather than relying on `auto-trailing-slash` (which applies to files, not redirects).
3. **`scripts/check-contrast.mjs` is added** to `npm run check`, so the accent's contrast and sRGB-range requirements stay enforced after future edits.
4. **`/post/index.xml` → `/rss.xml`** is added (the old per-section feed).

Task 1 records these in the spec.

## File map

| Path | Responsibility | Task |
|---|---|---|
| `package.json`, `package-lock.json`, `.node-version` | Toolchain and scripts | 1 |
| `wrangler.jsonc` | Workers static-assets config | 1 |
| `LICENSE.sarking` | The starter's MIT notice (theme attribution) | 1 |
| `scripts/lib/dist.mjs` | Shared: resolve a URL path to a file in `dist/` | 2 |
| `scripts/check-links.mjs` | Fail on internal links to missing files | 2 |
| `scripts/test/*.test.mjs` | Unit tests for the check scripts | 2, 5, 8, 9 |
| `src/components/Header.astro`, `src/layouts/Base.astro`, `src/lib/site.ts` | Starter notice removed | 3 |
| `src/pages/blog/[...page].astro`, `src/data/{navigation,scripts,visibility}.json` | Forms and newsletter removed | 4 |
| `src/styles/tokens.css` | Almanac + purple accent | 5 |
| `scripts/check-contrast.mjs` | Contrast and sRGB-range check of accent tokens | 5 |
| `scripts/ingest-photos.mjs` | Slots for this site's covers and avatar | 6 |
| `public/images/**`, `src/lib/images.json` | Migrated images | 6 |
| `src/content/blog/*.md`, `src/content/authors/dennis-coldwell.md` | Migrated posts and author | 6 |
| `src/data/site.json`, `src/content/pages/{index,about}.md`, `public/favicon.svg`, `public/resume/dennis-coldwell.pdf` | Site identity | 7 |
| `public/_redirects` | 301s from old URLs | 8 |
| `scripts/check-redirects.mjs` | Redirect targets exist; every post has a redirect | 8 |
| `scripts/check-live.mjs` | Live HTTP check of a deployment | 9 |
| `README.md`, `CONTENT-GUIDE.md` | Setup, Cloudflare checklist, manual checks, content conventions | 10 |

---

### Task 1: Scaffold the starter with a self-contained toolchain

**Files:**
- Create: everything from the starter, `.node-version`, `LICENSE.sarking`
- Modify: `package.json`, `wrangler.jsonc`, `.gitignore`, `docs/superpowers/specs/2026-12-25-blog-reboot-design.md`
- Delete: `netlify.toml`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `photos`, `test`, `check`, `deploy`, `prepare`. Later tasks extend `check`.

- [ ] **Step 1: Scaffold into a temp folder**

```bash
TMP=$(mktemp -d)
npm create astro@latest "$TMP/starter" -- --template fictiontribe/galley/starters/astro-blog --no-install --no-git --skip-houston --yes
ls "$TMP/starter"
```

Expected: `astro.config.ts`, `package.json`, `src/`, `public/`, `scripts/`, `wrangler.jsonc` and so on are listed.

- [ ] **Step 2: Copy it into the repo, keeping this repo's own files**

```bash
cd /Users/dencold/src/github.com/dencold/dencold-dot-com
cp "$TMP/starter/LICENSE" LICENSE.sarking
rsync -a --exclude LICENSE --exclude README.md --exclude .gitignore --exclude netlify.toml "$TMP/starter/" ./
git status --short | head -40
```

Expected: new starter files appear; `LICENSE`, `README.md`, `.gitignore`, `CLAUDE.md`, `.githooks/`, `docs/` are unchanged.

- [ ] **Step 3: Pin Node and add the toolchain to `package.json`**

```bash
echo 26 > .node-version
npm pkg set engines.node=">=26" packageManager="npm@11.21.3" name="dencold-dot-com" description="www.dencold.com"
npm pkg delete scripts.galley scripts.thumbnails scripts.check:type keywords
npm pkg set scripts.test="node --test scripts/test/" \
  scripts.check="npm test && astro check && astro build" \
  scripts.deploy="astro build && wrangler deploy" \
  scripts.prepare="git config core.hooksPath .githooks || true"
npm install --save-dev wrangler @astrojs/check typescript
```

The `prepare` script turns on the commit hook for every clone. `|| true` keeps `npm ci` working where there is no git checkout.

- [ ] **Step 4: Name the Worker**

Replace `wrangler.jsonc` with:

```jsonc
// Cloudflare Workers, static assets only. Workers Builds runs `npm run check`
// then `npx wrangler deploy` (the project's own wrangler) on every push.
{
  "name": "dencold-dot-com",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash"
  }
}
```

- [ ] **Step 5: Add the starter's photo working folders to `.gitignore`**

Append:

```
# Photo working folders (scripts/ingest-photos.mjs reads from anywhere)
/photos-in/
shots/
```

- [ ] **Step 6: Record the planning deviations in the spec**

In `docs/superpowers/specs/2026-12-25-blog-reboot-design.md`:
- Under "### Images", replace the first bullet with: "Covers and the avatar go through the starter's `npm run photos` script (`scripts/ingest-photos.mjs`, slots edited for this site): WebP at `public/images/blog/<name>.webp` plus a half-width copy, recorded in `src/lib/images.json`. Inline screenshots are copied as they are to `public/images/blog/<name>.png`, since the script always crops; Sarking shows images missing from `images.json` as they are."
- Under "### Redirects", replace "Each post line is also matched without the trailing slash (`auto-trailing-slash` handles this for files; verified by `check:live`; extra lines added if it doesn't)." with "Each old post URL has two lines, with and without the trailing slash. `/post/index.xml` also redirects to `/rss.xml`."
- Under "### `npm run check`", add item 5: "`scripts/check-contrast.mjs` (new, no dependencies): fails if any accent token pair falls below 4.5:1 or any accent value is outside sRGB."

- [ ] **Step 7: Verify the toolchain builds the untouched starter**

```bash
npm ci
npm run build
npx wrangler --version
ls node_modules/.bin/wrangler
git config core.hooksPath
```

Expected: build completes ("Complete!"), `dist/index.html` exists, wrangler prints a version from `node_modules/.bin/wrangler`, `core.hooksPath` prints `.githooks`. `npm test` isn't run yet (no tests exist).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "Scaffold Sarking starter with a self-contained toolchain"
```

---

### Task 2: Internal link checker

**Files:**
- Create: `scripts/lib/dist.mjs`, `scripts/check-links.mjs`, `scripts/test/check-links.test.mjs`
- Modify: `package.json` (`check` script)

**Interfaces:**
- Produces: `resolveInDist(distDir: string, urlPath: string): string | null` (absolute file path or null), from `scripts/lib/dist.mjs`. `extractLinks(html: string): string[]`, `findHtmlFiles(dir: string): string[]`, `checkLinks(distDir: string): Array<{ page: string, url: string }>`, from `scripts/check-links.mjs`.

- [ ] **Step 1: Write the failing tests**

`scripts/test/check-links.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/scripts/lib/dist.mjs'`.

- [ ] **Step 3: Implement**

`scripts/lib/dist.mjs`:

```js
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
```

`scripts/check-links.mjs`:

```js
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
```

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: 3 tests pass.

- [ ] **Step 5: Add it to `check` and run it on the starter**

```bash
npm pkg set scripts.check="npm test && astro check && astro build && node scripts/check-links.mjs dist"
npm run check
```

Expected: passes on the untouched starter. If `astro check` reports errors in the starter's own code, record them, and fix them only if the fix is a one-liner; otherwise ask before continuing. If check-links reports links into `/__gallery/` or other starter-only paths, note them: Task 3 removes those.

- [ ] **Step 6: Commit**

```bash
git add scripts/lib/dist.mjs scripts/check-links.mjs scripts/test/check-links.test.mjs package.json
git commit -m "Add internal link checker to npm run check"
```

---

### Task 3: Remove Galley CMS tooling and the starter notice

**Files:**
- Delete: `galley.config.json`, `galley/`, `starter.json`, `starter-notice.json`, `src/components/StarterNotice.astro`, `scripts/gallery/`, `scripts/make-thumbnails.mjs`, `scripts/check-type.mjs`
- Modify: `src/components/Header.astro:7,17`, `src/layouts/Base.astro:111`, `src/lib/site.ts:23-31`, `astro.config.ts`

**Interfaces:**
- Consumes: `npm run check` from Task 2.
- Produces: no starter-notice API (`starterNotice`, `StarterNotice` type removed from `src/lib/site.ts`).

- [ ] **Step 1: Prove the notice is there now**

```bash
grep -l 'starter-notice' dist/index.html
```

Expected: `dist/index.html` (from Task 2's build).

- [ ] **Step 2: Delete the files**

```bash
git rm -r -q galley.config.json galley starter.json starter-notice.json src/components/StarterNotice.astro scripts/gallery scripts/make-thumbnails.mjs scripts/check-type.mjs
```

- [ ] **Step 3: Remove the references**

- `src/components/Header.astro`: delete line 7 (`import StarterNotice from "./StarterNotice.astro";`) and line 17 (`<StarterNotice />`).
- `src/layouts/Base.astro`: delete the line `if (localStorage.getItem("starter-notice") === "hidden") document.documentElement.classList.add("starter-notice-hidden");` (line 111). If it's the only statement in its `try { … }` or `<script>` block, delete the block.
- `src/lib/site.ts`: delete the `export interface StarterNotice { … }` block (from line 23) and the line `export const starterNotice = …` (line 31). If `site.ts` imports `starter-notice.json`, delete that import too.
- `astro.config.ts`: delete `import sectionGallery from "./scripts/gallery/integration.mjs";`, the comment `// Only for \`npm run thumbnails\`…` and `// Never part of a normal build.`, and the line `...(process.env.SECTION_GALLERY ? [sectionGallery()] : []),`.

Then confirm nothing else refers to removed files:

```bash
grep -rn 'starter-notice\|starterNotice\|StarterNotice\|scripts/gallery\|make-thumbnails\|check-type\|galley.config\|starter.json' --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.astro --exclude-dir=docs . 
```

Expected: no output. Matches in `README.md` are fine here: Task 10 rewrites it. Anything in `src/galley/` is the vendored kit: leave it, as long as the build passes.

- [ ] **Step 4: Verify**

```bash
npm run check
grep -c 'starter-notice' dist/index.html
```

Expected: check passes; grep prints `0`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Remove Galley CMS tooling and the starter notice"
```

---

### Task 4: Remove forms, newsletter, consent and their pages

**Files:**
- Delete: `src/content/forms/contact.json`, `src/content/forms/newsletter.json`, `src/content/pages/{contact,subscribe,privacy}.md`, `src/components/NewsletterBand.astro`
- Create: `src/content/forms/.gitkeep`
- Modify: `src/pages/blog/[...page].astro:9,63`, `src/data/navigation.json`, `src/data/scripts.json`, `src/data/visibility.json:23`

**Interfaces:**
- Consumes: `npm run check` (check-links catches any leftover nav link to a removed page).

- [ ] **Step 1: Delete pages, forms and the band**

```bash
git rm -q src/content/forms/contact.json src/content/forms/newsletter.json src/content/pages/contact.md src/content/pages/subscribe.md src/content/pages/privacy.md src/components/NewsletterBand.astro
touch src/content/forms/.gitkeep
```

The empty `forms` collection stays defined in `src/content.config.ts`: the `newsletter` and `contact` section types reference it, and they're simply unused.

- [ ] **Step 2: Remove the band from the blog index**

In `src/pages/blog/[...page].astro`, delete line 9 (`import NewsletterBand from "../../components/NewsletterBand.astro";`) and line 63 (`<NewsletterBand />`).

- [ ] **Step 3: Replace `src/data/navigation.json`**

```json
{
  "header": [
    { "label": "Writing", "href": "/blog/" },
    { "label": "Topics", "href": "/tags/" },
    { "label": "About", "href": "/about/" }
  ],
  "footer": [
    {
      "heading": "Read",
      "links": [
        { "label": "Writing", "href": "/blog/" },
        { "label": "Archive", "href": "/archive/" },
        { "label": "Topics", "href": "/tags/" },
        { "label": "Search", "href": "/search/" }
      ]
    },
    {
      "heading": "Follow",
      "links": [
        { "label": "RSS feed", "href": "/rss.xml" },
        { "label": "JSON feed", "href": "/feed.json" }
      ]
    },
    {
      "heading": "Site",
      "links": [
        { "label": "About", "href": "/about/" },
        { "label": "For AI agents", "href": "/llms.txt" }
      ]
    }
  ],
  "legal": []
}
```

If the build reports that `cta` is required by the navigation's type, set `"cta": null`, or read how `Header.astro` uses `cta` and make it optional there with `navigation.cta &&`.

- [ ] **Step 4: Switch off analytics and the consent banner**

In `src/data/scripts.json`, set `"scripts": []` (delete the Plausible example), and leave the `consent` block as it is. In `src/data/visibility.json` line 23, remove `"/privacy/", ` from the `optional` list.

- [ ] **Step 5: Verify**

```bash
npm run check
ls dist/subscribe dist/contact dist/privacy 2>&1 | grep -c 'No such file'
grep -rlE 'Counting visits|data-galley-form|/subscribe/|/privacy/|/contact/' dist --include=*.html | wc -l
```

Expected: check passes; first count `3`; second count `0`. If the banner text still appears, read `src/galley/components/ConsentBanner.astro` to find the condition that renders it, and set `consent.mode` in `scripts.json` to the value that disables it (for example `"none"` if the kit supports it).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Remove forms, newsletter, consent banner and their pages"
```

---

### Task 5: Almanac look with the purple accent, and a contrast check

**Files:**
- Modify: `src/styles/tokens.css`, `package.json`
- Create: `scripts/check-contrast.mjs`, `scripts/test/check-contrast.test.mjs`
- Delete: `src/styles/themes/`, unused font packages

**Interfaces:**
- Produces: `oklchToLinearRgb(L: number /*0–100*/, C: number, h: number): [number, number, number]`, `inGamut(rgb): boolean`, `contrastRatio(a: rgb, b: rgb): number`, `parseTokens(css: string): Map<string, { light: [L,C,h], dark: [L,C,h] }>`, `checkContrast(css: string): string[]` (error messages), from `scripts/check-contrast.mjs`.

- [ ] **Step 1: Write the failing tests**

`scripts/test/check-contrast.test.mjs`. The expected ratios were computed independently while planning:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { oklchToLinearRgb, inGamut, contrastRatio, parseTokens, checkContrast } from "../check-contrast.mjs";

const cream = oklchToLinearRgb(96.8, 0.016, 90);
const navy = oklchToLinearRgb(19, 0.026, 265);

test("contrast of the accent against Almanac's grounds", () => {
  assert.equal(contrastRatio(oklchToLinearRgb(52, 0.24, 281), cream).toFixed(2), "5.58");
  assert.equal(contrastRatio(oklchToLinearRgb(76, 0.12, 282), navy).toFixed(2), "8.40");
  assert.equal(contrastRatio(cream, oklchToLinearRgb(52, 0.24, 281)).toFixed(2), "5.58");
});

test("inGamut rejects colors outside sRGB", () => {
  assert.equal(inGamut(oklchToLinearRgb(76, 0.12, 282)), true);
  assert.equal(inGamut(oklchToLinearRgb(76, 0.15, 282)), false);
});

test("parseTokens reads light-dark oklch pairs", () => {
  const tokens = parseTokens(":root {\n  --color-accent: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));\n}");
  assert.deepEqual(tokens.get("--color-accent"), { light: [52, 0.24, 281], dark: [76, 0.12, 282] });
});

test("checkContrast flags a low-contrast accent and passes a good one", () => {
  const base = [
    "--color-background: light-dark(oklch(96.8% 0.016 90), oklch(19% 0.026 265));",
    "--color-text: light-dark(oklch(22.5% 0.03 265), oklch(94% 0.015 90));",
    "--color-accent-strong: light-dark(oklch(44% 0.22 281), oklch(84% 0.08 283));",
    "--color-accent-soft: light-dark(oklch(92.4% 0.035 281), oklch(30% 0.07 281));",
    "--color-accent-contrast: light-dark(oklch(98.4% 0.008 90), oklch(19% 0.026 265));",
    "--color-inverse-background: light-dark(oklch(22.5% 0.03 265), oklch(14% 0.022 265));",
    "--color-inverse-accent: light-dark(oklch(76% 0.12 282), oklch(76% 0.12 282));",
    "--color-chart-1: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));",
    "--astro-code-background: light-dark(oklch(94.6% 0.02 88), oklch(16% 0.024 265));",
    "--astro-code-token-keyword: light-dark(oklch(46% 0.22 281), oklch(76% 0.12 282));",
  ].join("\n");
  const good = `${base}\n--color-accent: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));`;
  const bad = `${base}\n--color-accent: light-dark(oklch(70% 0.15 281), oklch(76% 0.12 282));`;
  assert.deepEqual(checkContrast(good), []);
  assert.ok(checkContrast(bad).some((message) => message.includes("--color-accent on --color-background (light)")));
});
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/scripts/check-contrast.mjs'`.

- [ ] **Step 3: Implement `scripts/check-contrast.mjs`**

```js
#!/usr/bin/env node
// Fails if an accent color in src/styles/tokens.css falls below 4.5:1 against
// what it sits on, in light or dark mode, or lies outside sRGB.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MIN = 4.5;
/** [foreground, background]: each pair is checked in light and dark mode. */
const PAIRS = [
  ["--color-accent", "--color-background"],
  ["--color-accent-strong", "--color-background"],
  ["--color-text", "--color-accent-soft"],
  ["--color-accent", "--color-accent-soft"],
  ["--color-accent-contrast", "--color-accent"],
  ["--color-inverse-accent", "--color-inverse-background"],
  ["--astro-code-token-keyword", "--astro-code-background"],
];
const GAMUT = ["--color-accent", "--color-accent-strong", "--color-accent-soft", "--color-inverse-accent", "--color-chart-1", "--astro-code-token-keyword"];

export function oklchToLinearRgb(L, C, h) {
  const l0 = L / 100;
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (l0 + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (l0 - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (l0 - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const inGamut = (rgb) => rgb.every((channel) => channel >= -0.001 && channel <= 1.001);

export function contrastRatio(a, b) {
  const luminance = (rgb) => {
    const [r, g, bl] = rgb.map((channel) => Math.min(1, Math.max(0, channel)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const OKLCH = String.raw`oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)\s*\)`;
export function parseTokens(css) {
  const tokens = new Map();
  const pattern = new RegExp(String.raw`(--[\w-]+)\s*:\s*light-dark\(\s*${OKLCH}\s*,\s*${OKLCH}\s*\)`, "g");
  for (const [, name, ...values] of css.matchAll(pattern)) {
    const [l1, c1, h1, l2, c2, h2] = values.map(Number);
    tokens.set(name, { light: [l1, c1, h1], dark: [l2, c2, h2] });
  }
  return tokens;
}

export function checkContrast(css) {
  const tokens = parseTokens(css);
  const errors = [];
  for (const name of new Set([...PAIRS.flat(), ...GAMUT])) {
    if (!tokens.has(name)) errors.push(`${name} is missing or isn't light-dark(oklch(…), oklch(…))`);
  }
  if (errors.length) return errors;
  for (const [fg, bg] of PAIRS) {
    for (const mode of ["light", "dark"]) {
      const ratio = contrastRatio(oklchToLinearRgb(...tokens.get(fg)[mode]), oklchToLinearRgb(...tokens.get(bg)[mode]));
      if (ratio < MIN) errors.push(`${fg} on ${bg} (${mode}): ${ratio.toFixed(2)}:1, needs ${MIN}:1`);
    }
  }
  for (const name of GAMUT) {
    for (const mode of ["light", "dark"]) {
      if (!inGamut(oklchToLinearRgb(...tokens.get(name)[mode]))) errors.push(`${name} (${mode}) is outside sRGB`);
    }
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkContrast(readFileSync(process.argv[2] ?? "src/styles/tokens.css", "utf8"));
  for (const error of errors) console.error(error);
  console.log(errors.length ? `${errors.length} color problems.` : "Accent colors: contrast and range OK.");
  process.exit(errors.length ? 1 : 0);
}
```

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: all tests pass (check-links and check-contrast).

- [ ] **Step 5: Make Almanac the look and set the accent**

```bash
cp src/styles/themes/almanac.css src/styles/tokens.css
```

In `src/styles/tokens.css`:
- In the header comment, change `Look: ALMANAC — …` to `Look: ALMANAC, with dencold's purple accent (hue 281) in place of ink blue and lamplight.` Delete the paragraph about the three looks in `src/styles/themes/` and the `cp` example, because that folder is being removed.
- Replace these declarations, leaving every other line as it is:

```css
  --color-accent: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));
  --color-accent-strong: light-dark(oklch(44% 0.22 281), oklch(84% 0.08 283));
  --color-accent-soft: light-dark(oklch(92.4% 0.035 281), oklch(30% 0.07 281));
  --color-inverse-accent: light-dark(oklch(76% 0.12 282), oklch(76% 0.12 282));
  --color-chart-1: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));
  --astro-code-token-keyword: light-dark(oklch(46% 0.22 281), oklch(76% 0.12 282));
```

`--color-accent-contrast` stays as it is.

- [ ] **Step 6: Remove the other looks and their fonts**

```bash
git rm -r -q src/styles/themes
grep -rhoE '@fontsource-variable/[a-z0-9-]+' src | sort -u
```

Expected output: exactly `fraunces`, `instrument-sans`, `martian-mono`, `source-serif-4`. Then:

```bash
npm uninstall @fontsource-variable/bricolage-grotesque @fontsource-variable/geist-mono @fontsource-variable/jetbrains-mono @fontsource-variable/literata @fontsource-variable/newsreader @fontsource-variable/schibsted-grotesk
```

If the grep lists any of these, that file still imports it: keep that package and tell the user which file uses it.

- [ ] **Step 7: Add the contrast check to `check` and verify**

```bash
npm pkg set scripts.check="npm test && node scripts/check-contrast.mjs && astro check && astro build && node scripts/check-links.mjs dist"
npm run check
npm run dev
```

Expected: check passes and prints "Accent colors: contrast and range OK." In the dev server (http://localhost:4321), links and buttons are purple in light mode and periwinkle in dark mode (use the header's theme switch). Stop the dev server.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "Set Almanac look with purple accent and add contrast check"
```

---

### Task 6: Replace sample content with the migrated posts, images and author

**Files:**
- Modify: `scripts/ingest-photos.mjs` (`SLOTS`), `src/lib/images.json`
- Delete: `src/content/blog/*` (samples), `src/content/authors/*` (samples), `src/content/series/*`, `public/images/blog/*`, `public/images/people/*`
- Create: `src/content/blog/{end-of-inheritance-pycon2013,django-caching-with-redis,complete-git-removal,migrating-to-aws-container-registry,hugo-hasper,npm-package-upgrades}.md`, `src/content/authors/dennis-coldwell.md`, `src/content/series/.gitkeep`, images under `public/images/`

**Interfaces:**
- Produces: author id `dennis-coldwell`; post slugs as listed; image paths `/images/blog/<name>.webp` (covers), `/images/blog/<name>.png` (screenshots), `/images/people/dennis-coldwell.webp`. Tasks 7 and 8 rely on these exact names.

The home, about and 404 pages still contain sample text after this task; Task 7 replaces it. Its links may point at sample posts that no longer exist, which check-links will flag. That's expected: in Step 9, fix only references to removed images and posts in `src/content/pages/*.md`, by pointing them to `/blog/` and to `/images/people/dennis-coldwell.webp`.

- [ ] **Step 1: Fetch the old site to a temp folder**

```bash
OLD=$(mktemp -d)
git clone --depth 1 https://github.com/dencold/ARCHIVE-dencold-dot-com.git "$OLD/repo"
ls "$OLD/repo/content/post"
```

Expected: `2013 2014 2016 2017 2019`.

- [ ] **Step 2: Remove the sample content**

```bash
git rm -r -q src/content/blog src/content/authors src/content/series public/images/blog public/images/people
mkdir -p src/content/blog src/content/authors src/content/series public/images/blog public/images/people
touch src/content/series/.gitkeep
echo '{}' > src/lib/images.json
```

`public/images/share.jpg` stays until Step 3 replaces it.

- [ ] **Step 3: Point the photo script at this site's pictures and run it**

In `scripts/ingest-photos.mjs`, replace the whole `const SLOTS = { … };` object with this. Widths are kept at or below each crop's real width, so nothing is enlarged.

```js
const SLOTS = {
  "auggie-nathanial": { path: "/images/blog/auggie-nathanial.webp", ratio: 3 / 2, width: 1000 },
  "chestnut-cache": { path: "/images/blog/chestnut-cache.webp", ratio: 3 / 2, width: 1500 },
  pumpkin: { path: "/images/blog/pumpkin.webp", ratio: 3 / 2, width: 1100 },
  "aws-ecr-cover": { path: "/images/blog/aws-ecr-cover.webp", ratio: 3 / 2, width: 1100 },
  graciela_hasper: { path: "/images/blog/graciela-hasper.webp", ratio: 3 / 2, width: 880 },
  "tree-dependencies": { path: "/images/blog/tree-dependencies.webp", ratio: 3 / 2, width: 1600, share: true },
  "dennis-coldwell": { path: "/images/people/dennis-coldwell.webp", ratio: 4 / 5, width: 400, position: "north" },
};
```

Then stage the originals under the slot names and run it:

```bash
IN=$(mktemp -d)
S="$OLD/repo/static/images"
cp "$S/content/2013/auggie-nathanial.jpg" "$S/content/2014/chestnut-cache.jpg" "$S/content/2016/pumpkin.jpg" "$S/content/2016/aws-ecr-cover.jpg" "$S/content/2016/graciela_hasper.jpg" "$S/content/2019/tree-dependencies.jpg" "$IN/"
cp "$S/site/avatar.jpg" "$IN/dennis-coldwell.jpg"
npm run photos -- "$IN"
ls public/images/blog public/images/people
```

Expected: "7 photographs placed."; each cover has `<name>.webp` and `<name>-<half>.webp`; `public/images/share.jpg` is regenerated from the tree photo; `src/lib/images.json` has 7 entries.

- [ ] **Step 4: Copy the inline screenshots as they are**

```bash
for f in 2014/redis_make_test 2014/redis_running 2014/django-redis-stargazers 2014/django-redis-cache-stargazers 2014/django_irc_redis 2016/hasper-home-page 2016/hasper-post-page 2016/aws-ec2-container-registry-pricing 2016/docker-hub-repositories 2016/aws-ecr-repositories 2016/aws-ecr-repositories-detail; do
  cp "$S/content/$f.png" public/images/blog/
done
ls public/images/blog/*.png | wc -l
```

Expected: `11`.

- [ ] **Step 5: Write the author**

`src/content/authors/dennis-coldwell.md`:

```markdown
---
name: Dennis Coldwell
role: Writes dencold
photo: /images/people/dennis-coldwell.webp
photoAlt: Black-and-white portrait of Dennis Coldwell outdoors, with trees behind.
bio: Software engineer in Berkeley, CA. Trying to leave things better than I found them.
links:
  - label: GitHub
    href: https://github.com/dencold
  - label: X
    href: https://x.com/dencold
---

Dennis is a software engineer with over 15 years of experience working in multiple industries. He loves living in California and feels lucky to live in a place surrounded by so much natural beauty. In the winter, you'll find him most weekends in the Tahoe Basin skiing at [Homewood Mountain](http://skihomewood.com/), where he volunteers as a member of the [National Ski Patrol](http://www.nsp.org/). During the summer, he's often on his bike [exploring](https://www.strava.com/athletes/dencold) the Bay Area. He is also a volunteer DJ and producer at the mighty [90.7 KALX](http://kalx.berkeley.edu/) radio station. He lives in Berkeley with his wife, son, and their pet cat, Mochi.
```

The body is the user's own bio from the old site (`content/author/dennis.md`), unchanged apart from "bay area" → "Bay Area". It's flagged for their review in Task 10.

- [ ] **Step 6: Write the posts' frontmatter**

Create each file with exactly this frontmatter. Step 7 appends the bodies.

`src/content/blog/end-of-inheritance-pycon2013.md`:

```markdown
---
title: The End of Object Inheritance
description: Notes from Augie Fackler and Nathaniel Manista's PyCon 2013 talk on why object inheritance undermines modularity, and what to build with instead.
date: 2013-03-18
author: dennis-coldwell
tags: [Python, PyCon]
image: /images/blog/auggie-nathanial.webp
imageAlt: The two speakers interviewed side by side in front of a blue O'Reilly backdrop.
---
```

`src/content/blog/django-caching-with-redis.md`:

```markdown
---
title: Django Caching with Redis
description: Django's caching docs leave out Redis. Here's how to install it, use it as Django's cache backend, and why it beats memcached on persistence and data structures.
date: 2014-01-08
author: dennis-coldwell
tags: [Django, Redis]
image: /images/blog/chestnut-cache.webp
imageAlt: A glossy horse chestnut sitting in its split, spiky husk on a log.
---
```

`src/content/blog/complete-git-removal.md`:

```markdown
---
title: Going Nuclear with Git Removal
description: Someone committed large movie files to our repository. git rm isn't enough, because history keeps them. Here's how to remove a file from every commit, safely.
date: 2016-02-18
author: dennis-coldwell
tags: [Git]
image: /images/blog/pumpkin.webp
imageAlt: A carved jack-o'-lantern with round glasses and a toothy grin, glowing in the dark.
---
```

`src/content/blog/migrating-to-aws-container-registry.md`:

```markdown
---
title: Migrating to AWS Container Registry
description: Why I moved my private Docker images from Docker Hub to AWS EC2 Container Registry, what it costs, and the steps to migrate.
date: 2016-05-14
author: dennis-coldwell
tags: [AWS, Docker]
image: /images/blog/aws-ecr-cover.webp
imageAlt: A speaker on a dark stage under a large Amazon Web Services logo, facing a packed audience.
---
```

`src/content/blog/hugo-hasper.md`:

```markdown
---
title: Introducing Hasper
description: Hasper is a Hugo theme I built for this blog, adapted from Ghost's Casper. A quick tour of its home page, post page and features.
date: 2016-11-14
author: dennis-coldwell
tags: [Hugo]
image: /images/blog/graciela-hasper.webp
imageAlt: A watercolor of overlapping translucent shapes in yellow, orange, green, purple and blue.
---
```

`src/content/blog/npm-package-upgrades.md` (the newest post, marked `featured` so the home page leads with it):

```markdown
---
title: Understanding npm package upgrades
description: Coming back to a neglected Vue project, I wanted to know what was out of date and how to update safely, from npm outdated to update vs. upgrade and semver ranges.
date: 2019-05-04
author: dennis-coldwell
tags: [npm, JavaScript]
image: /images/blog/tree-dependencies.webp
imageAlt: Looking up into a banyan tree whose many trunks and aerial roots spread under a green canopy.
featured: true
---
```

- [ ] **Step 7: Append the bodies and convert them to this site's conventions**

```bash
P="$OLD/repo/content/post"
for pair in 2013/end-of-inheritance-pycon2013 2014/django-caching-with-redis 2016/complete-git-removal 2016/migrating-to-aws-container-registry 2016/hugo-hasper 2019/npm-package-upgrades; do
  slug=${pair#*/}
  awk 'seen>=2 {print} /^---[[:space:]]*$/ {seen++}' "$P/$pair.md" >> "src/content/blog/$slug.md"
done
cd src/content/blog
# Image paths: old /images/content/YYYY/name.png → /images/blog/name.png
perl -pi -e 's#/images/content/\d{4}/([\w.-]+\.png)#/images/blog/$1#g' *.md
# Inline ```code``` spans → `code` (fenced blocks start at line start and aren't touched)
perl -pi -e 's/(?<=[^`\n])```([^`\n]+?)```(?!`)/`$1`/g' *.md
# Alt text for screenshots that had none
perl -pi -e 's#!\[\]\(/images/blog/redis_make_test.png\)#![Terminal output from running the Redis test suite after building it.](/images/blog/redis_make_test.png)#; s#!\[\]\(/images/blog/redis_running.png\)#![Terminal showing the Redis server starting up.](/images/blog/redis_running.png)#; s#!\[\]\(/images/blog/django-redis-stargazers.png\)#![GitHub star and fork counts for the django-redis repository.](/images/blog/django-redis-stargazers.png)#; s#!\[\]\(/images/blog/django-redis-cache-stargazers.png\)#![GitHub star and fork counts for the django-redis-cache repository.](/images/blog/django-redis-cache-stargazers.png)#; s#!\[\]\(/images/blog/django_irc_redis.png\)#![Chat log from the \#django IRC channel answering which Redis library to use.](/images/blog/django_irc_redis.png)#; s#!\[hasper home\]#![The Hasper home page: a full-width cover photo above a list of posts.]#; s#!\[hasper post\]#![A Hasper post page: a cover photo above the title and the post text.]#' django-caching-with-redis.md hugo-hasper.md
cd -
grep -rn '/images/content\|```[^`]*```\|!\[\]' src/content/blog
```

Expected: the final grep prints nothing. Then open each post and check by eye that:
- The body starts with the post's first paragraph. There's no leftover Hugo frontmatter and no heading that repeats the title.
- Each body line that started with "```" (a fence) is untouched. In `complete-git-removal.md`, lines starting `# Counting objects` sit inside a code block, not as headings.

The hasper alt texts are a guess at what the screenshots show. Open `public/images/blog/hasper-home-page.png` and `hasper-post-page.png` and correct the two alts to match.

- [ ] **Step 8: Check the crops**

Open each `public/images/blog/*.webp` cover and `public/images/people/dennis-coldwell.webp`. In each one, the subject should be fully in frame: both speakers' faces, the whole chestnut, the pumpkin's face, the stage and logo, the tree trunk, and the face in the portrait. If a crop cuts a subject off, add `position: "centre"` (or `"north"`, `"south"`, `"east"`, `"west"`) to that slot and rerun Step 3.

- [ ] **Step 9: Build and fix references to removed sample content**

```bash
npm run check
```

Expected: content-schema errors or broken links that point at removed sample posts and images in `src/content/pages/*.md` (home, about). Fix only those references: posts → `/blog/`, people images → `/images/people/dennis-coldwell.webp`, other images → `/images/blog/tree-dependencies.webp`. If a page section references a removed series (the `series` section on the home page), delete that section. Then rerun `npm run check` until it passes.

- [ ] **Step 10: Look at it**

Run `npm run dev` and open `/blog/`, each of the six posts, and `/tags/`. Check: six posts newest first; topics exactly Python, PyCon, Django, Redis, Git, AWS, Docker, Hugo, npm, JavaScript; code blocks highlighted; screenshots showing. Stop the dev server.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "Migrate six posts, their images and the author from the old site"
```

---

### Task 7: Site identity: settings, home, about, favicon and resume

**Files:**
- Modify: `src/data/site.json`, `src/content/pages/index.md`, `src/content/pages/about.md`, `public/favicon.svg`
- Create: `public/resume/dennis-coldwell.pdf`

**Interfaces:**
- Consumes: author `dennis-coldwell`, `/images/people/dennis-coldwell.webp`, `/images/share.jpg` (Task 6).

- [ ] **Step 1: Site settings**

In `src/data/site.json`, set these keys and leave all others (including `blog` and the rest of `labels`) unchanged:

```json
  "name": "dencold",
  "tagline": "Trying to leave things better than I found them.",
  "description": "Dennis Coldwell's blog: notes on software, tools and the things I learn building them.",
  "url": "https://www.dencold.com",
  "lang": "en",
  "locale": "en-US",
  "titleTemplate": "{title} · {site}",
  "shareImage": "/images/share.jpg",
  "shareImageAlt": "Looking up into a banyan tree whose many trunks and roots spread under a green canopy.",
  "social": [
    { "label": "GitHub", "href": "https://github.com/dencold" },
    { "label": "X", "href": "https://x.com/dencold" }
  ],
  "footerText": "Writing on this site is licensed under Creative Commons BY-SA 4.0 unless noted.",
```

Remove the `"email"` key. If the build then fails because `email` is required, set it to `""` and tell the user. In `labels.home`, set `"dencold home page"`. In `labels.theme.label`, set `"Color scheme"`. Then search the file for British spellings and change any in label values to US spelling:

```bash
grep -noiE '"[^"]*(colour|favour|organis|centre|licence|behaviour)[^"]*"' src/data/site.json
```

Expected after the edit: no output.

- [ ] **Step 2: Home page**

Replace `src/content/pages/index.md`:

```markdown
---
title: dencold
description: Dennis Coldwell's blog. Notes on software, tools and the things I learn building them.
sections:
  - type: intro
    layout: portrait
    image: /images/people/dennis-coldwell.webp
    imageAlt: Black-and-white portrait of Dennis Coldwell outdoors.
    eyebrow: Dennis Coldwell
    heading: Notes on software, tools and *leaving things better* than I found them.
    text: I'm a software engineer in Berkeley, California. This is where I write down what I learn.
    cta:
      label: Read the writing
      href: /blog/
    secondaryCta:
      label: About me
      href: /about/
  - type: featured
    more: 3
    layout: lead
  - type: posts
    eyebrow: Lately
    heading: More writing
    offset: 4
    limit: 5
    layout: list
    cta:
      label: Everything
      href: /blog/
  - type: topics
    eyebrow: Topics
    heading: What I write about
  - type: author
    author: dennis-coldwell
---
```

- [ ] **Step 3: About page**

Replace `src/content/pages/about.md`:

```markdown
---
title: About
description: Dennis Coldwell is a software engineer in Berkeley, California.
image: /images/share.jpg
sections:
  - type: intro
    layout: portrait
    image: /images/people/dennis-coldwell.webp
    imageAlt: Black-and-white portrait of Dennis Coldwell outdoors.
    eyebrow: About
    heading: Trying to leave things *better than I found them*.
    text: Software engineer, ski patroller, bike rider and college radio DJ.
  - type: author
    author: dennis-coldwell
    cta:
      label: Resume (PDF)
      href: /resume/dennis-coldwell.pdf
---
```

The author section shows the author's full bio from Task 6, so the bio only needs editing in one place.

- [ ] **Step 4: Resume and favicon**

```bash
mkdir -p public/resume
cp "$OLD/repo/static/resume/dennis-coldwell.pdf" public/resume/
```

(If `$OLD` is gone, re-clone it as in Task 6, Step 1.)

Replace `public/favicon.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#5C42EC"/>
  <path fill="#FBF8F0" d="M19.5 7h3v17.5h-2.8l-.2-1.6c-.9 1.3-2.3 1.9-4 1.9-3.4 0-5.6-2.6-5.6-6.4s2.2-6.4 5.6-6.4c1.6 0 2.9.6 4 1.7zm-3.4 8.1c-2 0-3.2 1.5-3.2 3.7s1.2 3.7 3.2 3.7 3.4-1.5 3.4-3.7-1.3-3.7-3.4-3.7z"/>
</svg>
```

- [ ] **Step 5: Verify**

```bash
npm run check
grep -o '<link rel="canonical" href="[^"]*"' dist/index.html
grep -c 'Sarking\|Ines\|example.com' dist/index.html dist/about/index.html dist/rss.xml
```

Expected: check passes; canonical is `https://www.dencold.com/`; every count is `0`. If any remain, find them with `grep -rn 'Sarking\|Ines\|Calloway\|Dougal\|example.com' src public --include=*.md --include=*.json --include=*.astro` and replace the visible sample text, without touching code identifiers. Then open `npm run dev` and look at the home and about pages in light and dark mode, and check the favicon in the browser tab.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Set site identity, home and about pages, favicon and resume"
```

---

### Task 8: Redirects and the redirect checker

**Files:**
- Create: `public/_redirects`, `scripts/check-redirects.mjs`, `scripts/test/check-redirects.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Consumes: `resolveInDist(distDir, urlPath)` from `scripts/lib/dist.mjs` (Task 2); post slugs (Task 6).
- Produces: `parseRedirects(text: string): Array<{ from: string, to: string, status: number }>`, `checkRedirects(rules, distDir: string, postSlugs: string[]): string[]`, from `scripts/check-redirects.mjs`. Task 9 imports `parseRedirects`.

- [ ] **Step 1: Write the failing tests**

`scripts/test/check-redirects.test.mjs`:

```js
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
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/scripts/check-redirects.mjs'`.

- [ ] **Step 3: Implement `scripts/check-redirects.mjs`**

```js
#!/usr/bin/env node
// Checks public/_redirects against the built site: every target exists in
// dist/, every rule is a 301, and every post has a redirect from its old
// address, with and without the trailing slash.
import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveInDist } from "./lib/dist.mjs";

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
  const slugs = readdirSync("src/content/blog").filter((name) => name.endsWith(".md")).map((name) => basename(name, ".md"));
  const errors = checkRedirects(rules, "dist", slugs);
  for (const error of errors) console.error(error);
  console.log(errors.length ? `${errors.length} redirect problems.` : `Redirects: ${rules.length} rules OK.`);
  process.exit(errors.length ? 1 : 0);
}
```

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 5: Write `public/_redirects`**

```
# Old Hugo site (dencold/ARCHIVE-dencold-dot-com) → Sarking. Exact paths first.
/post/2013/end-of-inheritance-pycon2013/        /blog/end-of-inheritance-pycon2013/        301
/post/2013/end-of-inheritance-pycon2013         /blog/end-of-inheritance-pycon2013/        301
/post/2014/django-caching-with-redis/           /blog/django-caching-with-redis/           301
/post/2014/django-caching-with-redis            /blog/django-caching-with-redis/           301
/post/2016/complete-git-removal/                /blog/complete-git-removal/                301
/post/2016/complete-git-removal                 /blog/complete-git-removal/                301
/post/2016/migrating-to-aws-container-registry/ /blog/migrating-to-aws-container-registry/ 301
/post/2016/migrating-to-aws-container-registry  /blog/migrating-to-aws-container-registry/ 301
/post/2016/hugo-hasper/                         /blog/hugo-hasper/                         301
/post/2016/hugo-hasper                          /blog/hugo-hasper/                         301
/post/2019/npm-package-upgrades/                /blog/npm-package-upgrades/                301
/post/2019/npm-package-upgrades                 /blog/npm-package-upgrades/                301
/post/index.xml                                 /rss.xml                                   301
/post/                                          /blog/                                     301
/post                                           /blog/                                     301
/author/dennis/                                 /about/                                    301
/author/dennis                                  /about/                                    301
/index.xml                                      /rss.xml                                   301
/post/*                                         /blog/                                     301
```

- [ ] **Step 6: Add it to `check` and verify**

```bash
npm pkg set scripts.check="npm test && node scripts/check-contrast.mjs && astro check && astro build && node scripts/check-links.mjs dist && node scripts/check-redirects.mjs"
npm run check
ls dist/_redirects
```

Expected: check passes and prints "Redirects: 19 rules OK."; `dist/_redirects` exists (Astro copies `public/`).

- [ ] **Step 7: Commit**

```bash
git add public/_redirects scripts/check-redirects.mjs scripts/test/check-redirects.test.mjs package.json
git commit -m "Add 301 redirects from old URLs and a redirect checker"
```

---

### Task 9: Live deployment checker

**Files:**
- Create: `scripts/check-live.mjs`, `scripts/test/check-live.test.mjs`
- Modify: `package.json` (`check:live`)

**Interfaces:**
- Consumes: `parseRedirects` from `scripts/check-redirects.mjs` (Task 8).
- Produces: `checkLive(base: string, rules, samplePost: string, fetchImpl = fetch): Promise<string[]>`.

- [ ] **Step 1: Write the failing tests**

`scripts/test/check-live.test.mjs` runs a real local HTTP server that acts like a correct deployment, then a broken one:

```js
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
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/scripts/check-live.mjs'`.

- [ ] **Step 3: Implement `scripts/check-live.mjs`**

```js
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
```

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 5: Run it against the real build locally with wrangler**

```bash
npm pkg set scripts.check:live="node scripts/check-live.mjs"
npm run build
npx wrangler dev --port 8787 &
sleep 5
npm run check:live -- http://localhost:8787
kill %1
```

Expected: "http://localhost:8787: redirects and pages OK." `wrangler dev` serves `dist/` with `_redirects` and `404-page` handling locally, the same way Cloudflare does. If a rule fails here, fix `public/_redirects`, rerun `npm run check`, and repeat.

- [ ] **Step 6: Commit**

```bash
git add scripts/check-live.mjs scripts/test/check-live.test.mjs package.json
git commit -m "Add live deployment checker"
```

---

### Task 10: Documentation and final verification

**Files:**
- Modify: `README.md`, `CONTENT-GUIDE.md`

- [ ] **Step 1: Write `README.md`**

````markdown
# dencold-dot-com

The source of https://www.dencold.com: an [Astro](https://astro.build) site built on the [Sarking](https://github.com/fictiontribe/galley/tree/main/starters/astro-blog) starter (MIT, see `LICENSE.sarking`), deployed to Cloudflare Workers static assets.

## Requirements

Node 26 (`.node-version`) and the npm that comes with it. Everything else is in `package.json`, so nothing needs installing globally.

```sh
npm ci            # also turns on the commit hook in .githooks/
npm run dev       # http://localhost:4321
npm run check     # unit tests, contrast, types, build, links, redirects
npm run preview   # serve dist/
```

## Writing

Posts are Markdown in `src/content/blog/<slug>.md` and are served at `/blog/<slug>/`. See `CONTENT-GUIDE.md` for frontmatter fields, tags and embeds. Cover photos go through `npm run photos -- <folder>`: add a slot to `scripts/ingest-photos.mjs` first. Screenshots go straight into `public/images/blog/`.

## Deploying

Every push to `main` deploys through Cloudflare Workers Builds, which runs `npm run check` and then `npx wrangler deploy`. A failed check stops the deploy. Other branches get preview URLs. `npm run deploy` deploys from your machine as a fallback.

### One-time Cloudflare setup

1. **Move DNS.** Add `dencold.com` to Cloudflare (Free plan). Compare the imported records with the current DNS host, especially email (MX, SPF, DKIM, DMARC). Then change the nameservers at the registrar. The old site keeps working throughout.
2. **Workers Builds.** Workers & Pages → Create → Import a repository → this repo. Build command `npm run check`, deploy command `npx wrangler deploy`, root directory `/`, production branch `main`, preview builds on.
3. **Check the `workers.dev` deployment.** Run `npm run check:live -- https://dencold-dot-com.<account>.workers.dev` and go through the manual checklist below.
4. **Domains.** On the Worker, add the Custom Domain `www.dencold.com`. Then add a Redirect Rule: when the hostname equals `dencold.com`, redirect dynamically to `concat("https://www.dencold.com", http.request.uri.path)` with status 301, keeping the query string.
5. **After switching over.** Run `npm run check:live -- https://www.dencold.com` and check that `curl -sI https://dencold.com/` returns a 301 to `https://www.dencold.com/`. Then shut down the old host.

### Manual checklist

- [ ] Home, a post, a topic, search, archive and About pages, in light and dark mode, at desktop and phone widths
- [ ] The purple accent on links and buttons; the cover crops
- [ ] `/rss.xml` loads in a feed reader
- [ ] The browser's network tab shows no requests to a font or script CDN

### Rolling back

Workers Builds keeps every deployment: roll back in the dashboard (Worker → Deployments) or with `npx wrangler rollback`.

## Commits

Imperative mood. No attribution trailers: see `CLAUDE.md`.
````

- [ ] **Step 2: Update `CONTENT-GUIDE.md`**

- In the frontmatter table, replace the `author` row's description with: `` `dennis-coldwell`. ``
- Replace the `tags` row's description with: `One to three, from the topics already in use (Python, PyCon, Django, Redis, Git, AWS, Docker, Hugo, npm, JavaScript). Write a project's name the way it writes it. A new tag makes a new topic page.`
- Replace the checklist line `Tags come from the existing list unless a new topic is really new.` with `Tags use the spellings above; a new topic only when it's really new.`
- Delete any paragraph or bullet that tells the reader to do something in Galley (the CMS editor or its Proof and Publish steps): `grep -n -i 'galley' CONTENT-GUIDE.md` lists them. Keep anything about the Markdown format itself.

- [ ] **Step 3: Final verification from a clean clone**

```bash
CLEAN=$(mktemp -d)
git clone -q --branch blog-reboot . "$CLEAN/site"
cd "$CLEAN/site"
npm ci
npm run check
git config core.hooksPath
printf 'Test\n\nCo-Authored-By: X <x@example.com>\n' > /tmp/msg-$$ && .githooks/commit-msg /tmp/msg-$$; echo "hook exit: $?"
cd -
git log --format=%B blog-reboot | grep -ci 'co-authored\|generated with'
```

Expected: `npm ci` and `npm run check` pass with no global tools; `core.hooksPath` prints `.githooks`; the hook exits `1`; the final count is `0`.

- [ ] **Step 4: Commit**

```bash
git add README.md CONTENT-GUIDE.md
git commit -m "Document setup, deploys and content conventions"
```

- [ ] **Step 5: Hand back to the user**

Report:
- **Done:** the task list with commit hashes, and the `npm run check` output.
- **For the user to review:** the six post `description`s and the cover and screenshot alt texts (Task 6), the home and about page wording (Task 7), and the author bio, which is from 2016 and mentions ski patrol, KALX and family.
- **Their manual steps:** the Cloudflare setup in `README.md`, steps 1–5.
- **Known weakness:** the `hugo-hasper` cover is only 899px wide.
- **Not done:** the branch hasn't been pushed. Ask before pushing.
