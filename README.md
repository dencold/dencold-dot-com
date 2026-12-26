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
