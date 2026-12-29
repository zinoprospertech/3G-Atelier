# 3G Fashion Atelier
## Run
1. `npm install`
2. `npm run images` downloads the source photos when they are not present.
3. `npm run dev` starts the Vite frontend. The `predev` hook generates responsive WebP files. For Cloudflare Pages Functions, D1-backed CMS content, and forms, copy `.dev.vars.example` to `.dev.vars` (PowerShell: `Copy-Item .dev.vars.example .dev.vars`; Command Prompt: `copy .dev.vars.example .dev.vars`), then run `npm run dev:full`.
4. `npm run build` type-checks, generates responsive WebP variants, builds the app, and writes per-route SEO snapshots, a sitemap, and a custom 404 page into `dist`.

## Deploy
1. `npx wrangler login`. Create the D1 database only if it does not exist, then put its ID in `wrangler.toml`.
2. Apply all pending migrations with `npx wrangler d1 migrations apply atelier --remote`. Migration `0007` copies existing form submissions and review statuses into tables that support a five-minute duplicate window; it retains the original tables as backups. Migration `0008` adds daily aggregate page-view analytics. Migration `0009` adds CMS role history, content review and revision history, internal notifications, task watchers, and shared meeting notes.
3. Push to GitHub. In Cloudflare, create a Pages project from the repository with build command `npm run build` and output directory `dist`.
4. Create a Turnstile widget for the site. The public site key is in `.env.production`; add the private `TURNSTILE_SECRET_KEY` in Pages > Settings > Variables and Secrets, then redeploy. Never use test keys live.
5. Custom domain: project > Custom domains.

## CMS
The admin interface is at `/cms` (the existing `/admin` route remains available). It uses individual password accounts and signed, HTTP-only sessions; it does not require paid Cloudflare Access or R2 services.

1. Set random `CMS_SESSION_SECRET` and `CMS_PASSWORD_PEPPER` values, each at least 32 characters, as Pages secrets. Keep the pepper stable; changing it requires resetting admin passwords.
2. The initial owner account is provisioned in D1 for the confirmed owner email. Sign in at `/cms` with the initial password provided during setup, then change it immediately.
3. Passwords must be at least 8 characters. Add co-admins from **Admins & roles** and share their initial passwords privately; they can change them after signing in.
4. Use the CMS to edit content and upload images. Images are stored in the existing D1 database and limited to 1 MiB each. Stay within Cloudflare's free D1 limits; uploads stop if those limits are reached.
5. The dashboard summarizes products, gallery images, recent form activity, daily page views, popular pages, and review moderation counts for authorized roles. Analytics are stored as page-and-day totals without visitor identifiers. Products and gallery entries have visual add/edit/remove forms; submissions can be searched and loaded in pages. Page prose uses a rich-text editor; navigation, form copy, SEO, social links, and video entries use structured fields rather than JSON. Home-page atelier standards are editable in **Site content > Home**. Only publish confirmed standards; do not add unverified years, awards, or customer counts.
6. The Services page reuses the editable home-page offers. The Reviews page displays only feedback that a customer explicitly agreed to share and an authorized reviewer approved. Video gallery entries use YouTube embed URLs; video files are not stored in D1. The contact page has separate Order & fitting, Feedback, Vendor registration, and Newsletter tabs. Product/service query prefill links remain supported.
7. Add the confirmed Instagram, Facebook, and TikTok profile URLs in **Contact and social links** to show them in the public footer.
8. Roles can separately grant site analytics, submission viewing, submission deletion, public-review moderation, content approval, and team meetings. Delegated administrators can manage only roles and administrators whose permissions are within their own access; the team area includes a recent activity log and role-change history. Custom roles use the CMS's registered capabilities; arbitrary permission strings are not accepted. The `Team meeting notes` capability depends on `Team workspace`.
9. Content edits are saved as drafts and submitted for review. A user with `Approve and publish content` must approve another user's revision before it becomes public. Published revisions remain in history and can be restored as a new draft. Existing live content is preserved and recorded as the migration's baseline revision.
10. Team members can watch tasks, mention colleagues by their CMS email in task comments, and create shared meeting notes with attendees and task-linked action items. The CMS notification inbox is internal only; notifications do not send email.

For local development, set `CMS_DEV_EMAIL` in `.dev.vars`; `npm run dev:full` enables a development-only identity bypass for that local run. Never set `CMS_LOCAL_DEV` in the Cloudflare Pages project. Set both random auth secrets in `.dev.vars` if you also want to test password sign-in.

Edit the copied file with your own values. Never commit `.dev.vars`.

## Read submissions
Cloudflare dashboard > D1 > atelier: `SELECT * FROM orders ORDER BY id DESC;` (also feedback, registrations, newsletter).

## Confirm
Confirm the business email address in [src/data/site.ts](./src/data/site.ts).
