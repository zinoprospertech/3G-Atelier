# 3G Fashion Atelier
## Run
1. `npm install`
2. `npm run images` (downloads the original photos; commit them)
3. `npm run dev` for pages only. For working forms: `cp .dev.vars.example .dev.vars`, then `npm run dev:full`.

## Deploy
1. `npx wrangler login`, `npx wrangler d1 create atelier`; put the ID in wrangler.toml.
2. `npx wrangler d1 migrations apply atelier --remote`
3. Push to GitHub. In Cloudflare: Workers & Pages > create a Pages project from the repo. Build `npm run build`, output `dist`.
4. Create a Turnstile widget for your domain. Set `VITE_TURNSTILE_SITE_KEY` (build variable) and `TURNSTILE_SECRET_KEY` (secret), then redeploy. The test keys accept everyone: never use them live.
5. Custom domain: project > Custom domains.

## Read submissions
Cloudflare dashboard > D1 > atelier: `SELECT * FROM orders ORDER BY id DESC;` (also feedback, registrations, newsletter).

## Confirm
Email address in src/data/site.ts.
