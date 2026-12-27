# 3G Fashion Atelier
## Run
1. `npm install`
2. `npm run images` (downloads the original photos; commit them)
3. `npm run dev` for pages only. For working forms, copy `.dev.vars.example` to `.dev.vars` (PowerShell: `Copy-Item .dev.vars.example .dev.vars`; Command Prompt: `copy .dev.vars.example .dev.vars`), then run `npm run dev:full`.

## Deploy
1. `npx wrangler login`. Create the D1 database only if it does not exist, then put its ID in `wrangler.toml`.
2. Apply migrations with `npx wrangler d1 migrations apply atelier --remote`.
3. Push to GitHub. In Cloudflare, create a Pages project from the repository with build command `npm run build` and output directory `dist`.
4. Create a Turnstile widget for the site. The public site key is in `.env.production`; add the private `TURNSTILE_SECRET_KEY` in Pages > Settings > Variables and Secrets, then redeploy. Never use test keys live.
5. Custom domain: project > Custom domains.

## CMS
The admin interface is at `/admin`. It uses individual password accounts and signed, HTTP-only sessions; it does not require paid Cloudflare Access or R2 services.

1. Set random `CMS_SESSION_SECRET` and `CMS_PASSWORD_PEPPER` values, each at least 32 characters, as Pages secrets. Keep the pepper stable; changing it requires resetting admin passwords.
2. The initial owner account is provisioned in D1 for the confirmed owner email. Sign in at `/admin` with the initial password provided during setup, then change it immediately.
3. Passwords must be at least 8 characters. Add co-admins from **Admins & roles** and share their initial passwords privately; they can change them after signing in.
4. Use the CMS to edit content and upload images. Images are stored in the existing D1 database and limited to 1 MiB each. Stay within Cloudflare's free D1 limits; uploads stop if those limits are reached.
5. The dashboard summarizes products, gallery images, and recent form activity. Products and gallery entries have visual add/edit/remove forms; submissions can be searched and loaded in pages. Page prose uses a rich-text editor; navigation, form copy, SEO, social links, and video entries use structured fields rather than JSON.
6. The Services page reuses the editable home-page offers. The Reviews page displays only feedback that a customer explicitly agreed to share and an authorized reviewer approved. Video gallery entries use YouTube embed URLs; video files are not stored in D1.
7. Roles can separately grant submission viewing, submission deletion, and public-review moderation. Delegated administrators can manage only roles and administrators whose permissions are within their own access; the team area includes a recent activity log.

For local development, set `CMS_DEV_EMAIL` in `.dev.vars`; `npm run dev:full` enables a development-only identity bypass for that local run. Never set `CMS_LOCAL_DEV` in the Cloudflare Pages project. Set both random auth secrets in `.dev.vars` if you also want to test password sign-in.

Edit the copied file with your own values. Never commit `.dev.vars`.

## Read submissions
Cloudflare dashboard > D1 > atelier: `SELECT * FROM orders ORDER BY id DESC;` (also feedback, registrations, newsletter).

## Confirm
Email address in src/data/site.ts.
