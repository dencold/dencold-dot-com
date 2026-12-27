# dencold.com blog reboot: design

**Date:** 2026-12-25
**Status:** approved in brainstorming, awaiting spec review
**Scope:** the public blog at `www.dencold.com` only. The password-protected private subdomain and the webapps (`/tools/*` pages and subdomains) each get their own spec later.

## Goal

Replace the old Hugo + Hasper (Casper port) site with an Astro site built on the Sarking starter, deployed to Cloudflare Workers static assets via Workers Builds. Everything follows Sarking and Astro conventions. Nothing from the old site's structure or styling is reproduced; only the raw content comes across.

## Decisions

| Area | Decision |
|---|---|
| Generator | Astro (as required by the starter, Node ≥ 22.23.4) |
| Starting point | `npm create astro@latest -- --template fictiontribe/galley/starters/astro-blog`, then trim the Galley CMS pieces |
| Look | Almanac |
| Headline font | Fraunces (Almanac default) |
| Body / UI / mono fonts | Almanac defaults: Source Serif 4, Instrument Sans, Martian Mono |
| Accent | A4 "electric" purple: light `oklch(52% 0.24 281)` ≈ `#5C42EC`, dark `oklch(76% 0.12 282)` ≈ `#A5A7FB` |
| URLs | Sarking's `/blog/<slug>/`, with 301 redirects from old addresses |
| Forms | None. No newsletter, contact, subscribe or privacy pages, and no consent banner or analytics |
| Authors | One: `dennis-coldwell` |
| Series | None in use; the feature stays in the code |
| Hosting | Cloudflare Workers static assets, deployed by Workers Builds from GitHub |
| Domain | `www.dencold.com` is canonical; the bare `dencold.com` 301-redirects to www |
| DNS | Moving to Cloudflare (currently elsewhere) |
| Dependencies | The repo is self-contained: no global installs, everything in `package.json` |

## 1. Repository and scaffold

### Self-contained toolchain

- `.node-version` pins Node to the major in use (26). `package.json` `engines.node` matches, and Workers Builds reads `.node-version`.
- `package-lock.json` committed; `packageManager` set in `package.json`.
- Dev dependencies: `wrangler`, `@astrojs/check`, `typescript`, plus the starter's `sharp`.
- Scripts: `dev`, `build`, `preview`, `photos` (starter), `check`, `check:live`, `deploy`.
- No script calls a package that isn't in `package.json`. The starter's `galley` script (`npx --yes galley-cms`) and `check:type` (needs an external Playwright and Chromium) are removed.
- Fonts come from `@fontsource-variable/*` npm packages; nothing loads from a CDN at runtime.
- `.superpowers/` added to `.gitignore`.

### Removed from the starter

- Galley CMS tooling: `galley.config.json`, `galley/` (templates, section pictures, previews), `starter.json`, `starter-notice.json`, `src/components/StarterNotice.astro` and its uses, `scripts/gallery/`, `scripts/make-thumbnails.mjs`, `scripts/check-type.mjs`, `CONTENT-GUIDE.md` references to Galley-only features.
- Host files for other hosts: `netlify.toml`.
- Font packages for the unused looks (Ledger: Newsreader, Schibsted Grotesk, Geist Mono; Fieldbook: Literata, Bricolage Grotesque, JetBrains Mono), and `src/styles/themes/` once Almanac is copied into `tokens.css`. These are removed only if nothing else imports them; the build confirms it.
- Forms and their pages: `src/content/forms/*`, `src/content/pages/{contact,subscribe,privacy}.md`, `NewsletterBand.astro` and the newsletter section usage.
- Analytics and consent: entries in `src/data/scripts.json` (left empty), so no banner renders.
- All sample content: posts, authors, series, and photos under `public/images/blog/` and `public/images/people/`.

### Kept

- `src/galley/` (vendored site kit, Apache-2.0). The Astro integration uses it for the Markdown copies of pages, `llms.txt`, structured data, `robots.txt` and `sitemap.xml`. `src/data/visibility.json` keeps the starter's defaults.
- The Markdown embed processor (charts, compare, verdict, timeline and so on) in `astro.config.ts`.
- `CONTENT-GUIDE.md`, trimmed to what applies to this site (update the tag list and author).

## 2. Site content and structure

### Pages and routes

- `/`: home, built from `src/content/pages/index.md` with sections: intro, featured (latest post), posts, topics, author. The starter's chart and series sections are removed.
- `/blog/` and `/blog/<slug>/`: six posts.
- `/tags/` and `/tags/<topic>/`
- `/archive/`, `/search/` (plus `search.json`)
- `/about/`: from `src/content/pages/about.md`
- `/authors/dennis-coldwell/`
- `/404.html`
- `/rss.xml`, `/feed.json`, `/llms.txt`, `/sitemap.xml`, `/robots.txt`, Markdown copies of pages
- `/resume/dennis-coldwell.pdf`: static file in `public/resume/`, same path as before

### Site settings (`src/data/site.json`)

- `name`: `dencold`
- `tagline`: "trying to leave things better than I found them"
- `description`: one short sentence built from the tagline, drafted during implementation for the user to edit
- `url`: `https://www.dencold.com`
- `lang`: `en`; `locale`: `en-US`
- `social`: GitHub `https://github.com/dencold`, X `https://x.com/dencold`
- `footerText`: a short Creative Commons BY-SA line, carrying over the old site's license
- `email`: left out unless the user supplies one (no contact page)
- `shareImage`: a new default share image, made from one of the migrated covers
- `labels`: US English spelling where the starter uses British (`Colour scheme` → `Color scheme`, and so on)

### Navigation (`src/data/navigation.json`)

- Header: Writing (`/blog/`), Topics (`/tags/`), About (`/about/`). No `cta`.
- Footer:
  - **Read**: Writing, Archive, Topics, Search
  - **Follow**: RSS feed, JSON feed
  - **Site**: About, For AI agents (`/llms.txt`)
- `legal`: empty.

### Look (`src/styles/tokens.css`)

Copy `src/styles/themes/almanac.css` to `tokens.css`, then change only the accent group:

| Token | Light | Dark |
|---|---|---|
| `--color-accent` | `oklch(52% 0.24 281)` | `oklch(76% 0.12 282)` |
| `--color-accent-strong` | derived: darker than accent in light mode, lighter in dark mode | derived |
| `--color-accent-soft` | derived: pale wash of hue 281 | derived: dark wash of hue 281 |
| `--color-accent-contrast` | unchanged (cream) | unchanged (navy) |
| `--color-chart-1` | aligned to the accent if the starter ties it to the accent | same |

Requirements for every changed color: text uses at least 4.5:1 against its background in both modes (checked at implementation), and every value is inside the sRGB range. Measured for the accent: 5.6:1 on cream, 5.85:1 against accent-contrast, and 8.4:1 on navy.

### Favicon

`public/favicon.svg`: a simple lowercase "d" mark in the accent purple. The old Hasper logo isn't reused.

## 3. Moving the content

Source: `github.com/dencold/ARCHIVE-dencold-dot-com`, `content/post/**` and `static/**`.

### Posts

Six posts move; `2017/chrome-dev-summit-2017.md` (raw notes without frontmatter) is excluded.

| Old file | New file | Tags |
|---|---|---|
| `2013/end-of-inheritance-pycon2013.md` | `src/content/blog/end-of-inheritance-pycon2013.md` | Python, PyCon |
| `2014/django-caching-with-redis.md` | `src/content/blog/django-caching-with-redis.md` | Django, Redis |
| `2016/complete-git-removal.md` | `src/content/blog/complete-git-removal.md` | Git |
| `2016/migrating-to-aws-container-registry.md` | `src/content/blog/migrating-to-aws-container-registry.md` | AWS, Docker |
| `2016/hugo-hasper.md` | `src/content/blog/hugo-hasper.md` | Hugo |
| `2019/npm-package-upgrades.md` | `src/content/blog/npm-package-upgrades.md` | npm, JavaScript |

Tag names are written as each project writes its own name, with one spelling per tag (slugs merge case-insensitively).

Frontmatter mapping:

| Hugo | Sarking |
|---|---|
| `title` | `title` |
| `date` | `date`, date only (`YYYY-MM-DD`) |
| `tags` | `tags`, from the table above |
| `image` | `image`, new `/images/blog/<name>.webp` path |
| none | `imageAlt`: written for each cover |
| none | `description`: one or two sentences, under 200 characters, drafted for the user to review |
| none | `author: dennis-coldwell` |
| `author`, `draft`, `share` | dropped |

Optional Sarking fields (`takeaways`, `sources`, `series`, `imageCaption`, `ai`) are left out unless the schema requires them.

Post text is copied unchanged except for image paths, which are rewritten to `/images/blog/<name>.webp`. The old posts contain no Hugo shortcodes.

### Images

- Covers and the avatar go through the starter's `npm run photos` script (`scripts/ingest-photos.mjs`, slots edited for this site): WebP at `public/images/blog/<name>.webp` plus a half-width copy, recorded in `src/lib/images.json`. Inline screenshots are copied as they are to `public/images/blog/<name>.png`, since the script always crops; Sarking shows images missing from `images.json` as they are.
- Covers are center-cropped to Sarking's 3:2 shape before conversion. Five of the six are about 16:9, so crops trim about 8% off each side; each is checked by eye.
- Known weakness: the `hugo-hasper` cover (`graciela_hasper.jpg`) is only 899px wide and will look soft at full cover width. It's kept for now and flagged for replacement.
- Avatar: `static/images/site/avatar.jpg` → `public/images/people/dennis-coldwell.webp` (+ `-400` copy, matching the starter's author images).
- Images the posts don't use (old logos, site cover, SVG marks) are not migrated.

### Author and About

- `src/content/authors/dennis-coldwell.md`: name Dennis Coldwell, location Berkeley, CA, bio "trying to leave things better than I found them", avatar, GitHub and X links.
- `src/content/pages/about.md`: built from the starter's about template with that bio, plus a link to `/resume/dennis-coldwell.pdf`. Text drafted for the user to edit.

### Redirects (`public/_redirects`)

All 301. Exact-path lines come before wildcard lines.

```
/post/2013/end-of-inheritance-pycon2013/      /blog/end-of-inheritance-pycon2013/      301
/post/2014/django-caching-with-redis/         /blog/django-caching-with-redis/         301
/post/2016/complete-git-removal/              /blog/complete-git-removal/              301
/post/2016/migrating-to-aws-container-registry/ /blog/migrating-to-aws-container-registry/ 301
/post/2016/hugo-hasper/                       /blog/hugo-hasper/                       301
/post/2019/npm-package-upgrades/              /blog/npm-package-upgrades/              301
/post/                                        /blog/                                   301
/post/*                                       /blog/                                   301
/author/dennis/                               /about/                                  301
/index.xml                                    /rss.xml                                 301
```

Each old post URL has two lines, with and without the trailing slash. `/post/index.xml` also redirects to `/rss.xml`. Old `/tags/<tag>/` addresses are left alone: Sarking serves `/tags/` too, so matching names keep working and others reach the 404 page. Old `/images/content/**` addresses aren't redirected.

## 4. Deploying and the domain

### In the repo

`wrangler.jsonc`:

```jsonc
{
  "name": "dencold-dot-com",
  "compatibility_date": "<date at implementation>",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash"
  }
}
```

`npm run deploy` = `astro build && wrangler deploy` (fallback; Workers Builds is the normal path).

### Cloudflare setup (manual, documented as a README checklist)

1. **Move DNS.** Add `dencold.com` to Cloudflare (Free plan). Check the imported records, especially email (MX, SPF, DKIM, DMARC), against the current DNS host. Switch the nameservers at the registrar. The old site keeps running throughout.
2. **Workers Builds.** Create a Worker from the GitHub repo. Build command `npm run check` (which includes the build; see section 5). Deploy command `npx wrangler deploy` (runs the project's own wrangler). Production branch `main`; preview builds for other branches and pull requests.
3. **Domains.** Add `www.dencold.com` as a Custom Domain on the Worker. Add a Redirect Rule `dencold.com/*` → `https://www.dencold.com/${1}`, 301, keeping the query string.
4. **Switch over.** Check the `*.workers.dev` deployment with `check:live` and the manual checklist, then attach the custom domain. Shut down the old host after the new site is confirmed on www.

### Preview addresses

The `workers.dev` and preview URLs stay public. Every page's canonical URL points to `https://www.dencold.com`, so copies don't compete in search.

## 5. Testing and checks

### `npm run check` (local, and in Workers Builds before deploy)

1. `astro check`: types and content-collection frontmatter.
2. `astro build`: the schemas reject bad frontmatter and broken embeds.
3. `scripts/check-links.mjs` (new, no dependencies): parses every HTML file in `dist/` and fails on any internal `href` or `src` (pages, images, files, feeds) that doesn't exist in `dist/`. External links aren't checked.
4. `scripts/check-redirects.mjs` (new, no dependencies): parses `public/_redirects`, fails if a target doesn't exist in `dist/`, or if any migrated post lacks a redirect line.
5. `scripts/check-contrast.mjs` (new, no dependencies): fails if any accent token pair falls below 4.5:1 or any accent value is outside sRGB.

Workers Builds runs `npm run check` as its build command, so a failed check stops the deploy.

### `npm run check:live -- <base-url>` (manual)

`scripts/check-live.mjs` (new, uses Node's built-in `fetch`): for every `_redirects` line, requests the source without following redirects and expects 301 with the right `Location`, both with and without a trailing slash for post paths. Then expects `/`, one post, `/rss.xml` and `/resume/dennis-coldwell.pdf` to return 200, and a made-up path to return 404. Run against `workers.dev` before switching over and against `https://www.dencold.com` after, plus `https://dencold.com/` → www.

### Manual checklist (in README)

- Home, a post, a topic, search, archive and About pages in light and dark mode, at desktop and phone widths
- Accent color and cover crops look right
- `/rss.xml` loads in a feed reader
- Fonts load with no requests to a third-party CDN (browser network tab)

### Rollback

Before switching over: the old site is untouched. After: Workers Builds keeps every deployment, so rolling back is one click in the dashboard or `npx wrangler rollback`.

## Out of scope

- Private subdomain and password Worker (own spec)
- `/tools/*` webapps and app subdomains (own specs)
- Newsletter, contact forms, analytics
- Replacing cover photos with new photography (later content work)
- Rewriting old post text

## Open items for the user

- Review the drafted post `description`s and cover `imageAlt` text.
- Review the drafted About page text.
- Supply an email address, if one should be shown anywhere.
- Replace the `hugo-hasper` cover when a better photo is available.
