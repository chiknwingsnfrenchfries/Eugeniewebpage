# eugeniedo.com

Static site built with [Astro](https://astro.build). Every page is a real HTML file at its own
URL, in French and English, so search engines and AI assistants can read it without running
JavaScript. Deployed to GitHub Pages by `.github/workflows/deploy-pages.yml` on every push to `main`.

## Four sites from one repo

| Site | Build | Output | Hosting |
|---|---|---|---|
| eugeniedo.com | `npm run build` | `dist/` | GitHub Pages (workflow on push to `main`) |
| landing1.eugeniedo.com (ads landing page, noindex) | `npm run build:landing` | `dist-landing/` | Cloudflare Pages project `landing1-eugeniedo`, connected to this repo |
| client.eugeniedo.com (client portal, noindex) | `npm run build:portal` | `dist-portal/` | Cloudflare Pages project `client-eugeniedo`, connected to this repo |
| admin.eugeniedo.com (Eugénie's portal admin, noindex) | `npm run build:admin` | `dist-admin/` | Cloudflare Pages project `admin-eugeniedo`, connected to this repo |

The ads landing page's routes are in `src-landing/pages/` (config: `astro.landing.config.mjs`,
static files: `public-landing/`). Its content is the same component as the indexed
valuation page on eugeniedo.com: `src/components/estimation/EstimationContent.astro`
(`variant="ads"` vs `variant="site"`). Copy: `src/lib/estimation-copy.js`; trust signals and
reviews: `src/lib/trust-copy.js`; form logic and tracking: `src/lib/estimation-form.js`.

### Cloudflare setup for landing1 (Pages)

Pages project **landing1-eugeniedo** (Workers & Pages → Create → "Continue to Pages" →
Import an existing Git repository). eugeniedo.com's DNS stays at Squarespace, which is why
this is Pages rather than a Worker: Workers custom domains need the DNS on Cloudflare.

| Setting | Value |
|---|---|
| Build command | `npm run build:landing` |
| Build output directory | `dist-landing` |
| Environment variable | `NODE_VERSION` = `22` |
| Production branch | `main` (other branches get preview deployments on `*.landing1-eugeniedo.pages.dev`) |
| Custom domain | `landing1.eugeniedo.com` |
| DNS (Squarespace) | CNAME `landing1` → `landing1-eugeniedo.pages.dev` |

Each push to the production branch redeploys. Response headers (noindex, caching) come from
`public-landing/_headers`.

## Client portal (client.eugeniedo.com)

Eugénie shares price valuations (and any other document) with a client. The client enters a
code, with no username or password. Every login and every document opened is:

1. saved in `portal_access_log` in Supabase (the permanent record),
2. added as a **Note on the client's Bigin contact**,
3. **emailed to Eugénie** (`PORTAL_NOTIFY_EMAIL`, default contact@eugeniedo.com),
4. sent to RudderStack as a server-side event (`Client Portal Login`, `Client Portal Document Opened`).

Steps 2–4 run on the server after the client gets their page, so an ad blocker or a slow
Bigin never loses or delays a record. A document opened twice in the same session is logged twice
but notified once. The portal page loads no tracking scripts.

| Piece | Where |
|---|---|
| Client page (FR `/`, EN `/en/`) | `src-portal/components/ClientPortal.astro`, copy in `src-portal/lib/copy.js` |
| Admin for Eugénie (admin.eugeniedo.com) | `src-admin/pages/index.astro` (reuses `src-portal` layout, styles, API helper) |
| Calls to the backend | `src-portal/lib/portal-api.js` |
| Backend (codes, sessions, files, Bigin, email, RudderStack, admin) | `supabase/functions/client-portal/index.ts` |
| Tables + private storage bucket | `supabase/migrations/20261205000000_client_portal.sql`, then `20261206000000_portal_clients_from_bigin.sql` |
| Security headers (noindex, CSP) | `public-portal/_headers` |

**Sending a code.** Eugénie writes her own email with a summary of the valuation. When she
generates a code, the admin gives her a block to paste at the end of it: a "Voir mon évaluation"
button, and under it a fallback line with the code ("if the button doesn't work, go to
client.eugeniedo.com and enter this code"). The button links to `client.eugeniedo.com/#code=…` and
**logs the client in directly**. The code is after the `#`, which browsers never send to a server,
and the page removes it from the address bar.

Email security systems (Outlook, Gmail, corporate filters) open links on their own, so a login from
the button is logged with `via = 'link'` and **notified only when a real person shows up**: the page
calls `confirm` on the first mouse move, tap, scroll or key, and opening a document also counts.
A scanner's visit stays in `portal_access_log` with `notified = false`, and the admin shows it as
"personne n'a bougé sur la page". A code typed by hand (`via = 'typed'`) is notified right away.

**Eugénie's login** (admin.eugeniedo.com) is a real email and password (Supabase Auth), with
"Mot de passe oublié?" (reset link by email) and "Mot de passe" (change it while logged in).
The admin is on its own domain so its login never shares a browser origin with the client pages.

Rules: one code per client (`XXXX-XXXX-XXXX`, letters and digits that can't be misread), valid
**120 days**, can be extended or turned off. Only a keyed hash of the code is stored, so Eugénie
sees a code once, when she generates it. To re-send a code she generates a new one, and the old one
stops working. A correct code opens a 2-hour session, and files are served through links that last
2 minutes. After 5 wrong codes from one IP in 15 minutes, logins are paused for that IP; after 200
wrong codes overall in 15 minutes, for everyone. The client needs to exist in Bigin already. There is no "new client" form:
the admin home page **starts from Bigin**. Eugénie searches (name, email, phone, or the contact's
Bigin link) and clicks "Ouvrir". The first time, the contact is added to the portal with its first
name, last name, email and phone copied from Bigin by the server, so nothing is typed by hand. The
language starts in French and can be changed at the top of the client's page. "Mettre à jour
depuis Bigin" copies them again after a change in Bigin. A Bigin contact can have only one portal client.

### Setup, once

1. **Database.** Supabase → SQL Editor: run `supabase/migrations/20261205000000_client_portal.sql`,
   then `supabase/migrations/20261206000000_portal_clients_from_bigin.sql`.
2. **Eugénie's admin login.** Supabase → Authentication:
   - Users → Add user → contact@eugeniedo.com, "Auto confirm" on. She can set her own password
     afterwards with "Mot de passe oublié?".
   - Sign In / Providers: turn off "Allow new users to sign up" (nothing else on the sites uses
     Supabase Auth). Only emails in `PORTAL_ADMIN_EMAILS` (default contact@eugeniedo.com) can use
     the admin, even with a valid login.
   - URL Configuration → Redirect URLs: add `https://admin.eugeniedo.com/` (where the reset link
     lands). Also add `https://*.admin-eugeniedo.pages.dev/` to test on preview deployments.
   - **SMTP Settings: required for password resets.** Supabase's built-in mailer only sends to
     the project's team members, a few emails an hour. Use Resend, which already sends the site's
     emails: host `smtp.resend.com`, port `465`, user `resend`, password = a Resend API key,
     sender `allo@mail.eugeniedo.com`, name `Eugénie Do`.
   - Email Templates → Reset Password: optionally put the text in French. Keep `{{ .ConfirmationURL }}`.
   - Password policy: minimum length 12 (the admin asks for 12 as well).
3. **Zoho (Bigin) API access.** In the Zoho API console for the account's data center
   (api-console.zoho.com, or the `.ca` / `.eu` one if Bigin is opened on that domain):
   *Self Client* → *Generate Code* with scope
   `ZohoBigin.modules.contacts.READ,ZohoBigin.modules.notes.CREATE` → exchange it within its time limit:
   ```
   curl -X POST "https://accounts.zoho.com/oauth/v2/token" \
     -d grant_type=authorization_code -d client_id=… -d client_secret=… -d code=…
   ```
   Keep the `refresh_token` from the answer.
4. **Secrets.** Supabase → Edge Functions → Secrets:

   | Secret | Value |
   |---|---|
   | `PORTAL_CODE_PEPPER` | output of `openssl rand -hex 32`. **Never change it**: every code and session would stop working. |
   | `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` | from step 3 |
   | `ZOHO_ACCOUNTS_URL` | only if not `.com`, e.g. `https://accounts.zohocloud.ca` |
   | `RUDDERSTACK_WRITE_KEY` | write key of an **HTTP API** source in RudderStack (optional) |
   | `PORTAL_NOTIFY_EMAIL`, `PORTAL_ADMIN_EMAILS` | optional, default contact@eugeniedo.com |
   | `RESEND_API_KEY` | already set for `send-lead-email` |

5. **Edge Function.** `supabase functions deploy client-portal --no-verify-jwt`, or create the
   function `client-portal` in the dashboard, paste `index.ts`, and turn **off** "Enforce JWT
   verification" (the function checks codes and the admin login itself).
6. **Cloudflare Pages.** New project **client-eugeniedo** from this repo:
   build command `npm run build:portal`, output `dist-portal`, `NODE_VERSION` = `22`,
   production branch `main`, custom domain `client.eugeniedo.com`.
   DNS at Squarespace: CNAME `client` → `client-eugeniedo.pages.dev`.
   Then a second project **admin-eugeniedo**, same settings except build command
   `npm run build:admin`, output `dist-admin`, custom domain `admin.eugeniedo.com`,
   CNAME `admin` → `admin-eugeniedo.pages.dev`.
7. **Test.** On admin.eugeniedo.com, use "Mot de passe oublié?" once to check the reset email arrives. Then create a test client linked to a test Bigin contact, upload a PDF,
   generate a code, paste the block into an email to yourself, click the button, then "Accéder", and open the PDF. Check that the note is in Bigin and the email arrived.
   The admin's client page shows how the Bigin note and the email went for every event. Hover
   "erreur" to see the reason.

## Run / build

```
npm ci
npm run dev        # local dev server
npm run build      # outputs dist/
npm run preview    # serve dist/ locally
```

## Where things are

```
src/lib/routes.js        every page and its URL in each language (+ noindex for placeholders)
src/lib/seo.js           <title> and meta description per page and language
src/lib/i18n.js          all page copy, FR + EN
src/lib/schema.js        structured data (RealEstateAgent) shown to search engines
src/lib/flags.js         SHOW_REVIEWS
src/lib/supabase.js      supabaseInsert() used by the forms (+ the project URL/key, also used by the portal)
supabase/migrations/     SQL for the leads/newsletter tables (run in the Supabase SQL editor)
supabase/functions/      send-lead-email and client-portal Edge Functions (deploy by pasting into Supabase)
src/layouts/Base.astro   <head>, nav, footer, CSS (imported in the original cascade order)
src/components/          Nav, Footer, Newsletter, InstagramFeed, Tracking, FadeUp
src/views/               one file per page type (Placeholder.astro: empty privacy + terms pages)
src/pages/[...path].astro  generates every route from routes.js
src/pages/index.astro    "/" → /fr/ or /en/; also redirects old #/fr/about style links
src/styles/              page CSS + links.css (makes <a> links look like the old buttons)
public/                  images, robots.txt, .nojekyll
```

## Adding a page

1. Add it to `ROUTES` in `src/lib/routes.js` with an `en` and `fr` path.
2. Add its title and description to `src/lib/seo.js`.
3. Create a view in `src/views/` and register it in `src/pages/[...path].astro`.

The sitemap and the language alternates pick it up automatically. Pages marked `noindex`
are left out of the sitemap.

## Tracking and consent

`src/components/Tracking.astro` loads, in order:

1. **GetTerms** consent banner (must be the first script). It sets Google Consent Mode defaults
   per region and shares consent with quiz.eugeniedo.com.
2. **RudderStack.** Every page view is sent for every visitor ("pre-consent" mode, session-only
   ID). When a visitor accepts Analytics, RudderStack switches to persistent cookies so their
   visits can be linked over time.
3. **Google Tag Manager.** GA4 and Google Ads tags inside it follow Consent Mode.

The footer has a "Cookie preferences" link that reopens the banner. Comments at the top of
`Tracking.astro` list the bugs that must not come back.

## History

The repo held only compiled output until 2026-11-15. The source was recovered as a Vite + React
app, checked to be pixel-identical to the live site, then moved to Astro and checked again
with full-page screenshot comparisons of every page in both languages, at desktop and phone width.
