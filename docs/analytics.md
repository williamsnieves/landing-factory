# Analytics and consent

A landing can measure its traffic in two ways (owner decision, 2026-12-22). Design: `openspec/changes/add-analytics/design.md`.

1. **Cookieless visit statistics for any landing: Cloudflare Web Analytics.** No cookie, nothing stored on the visitor's device, no banner. Aggregate figures (visits, pages, referrers, countries, Core Web Vitals) in the Cloudflare dashboard.
2. **Google Analytics 4 and the Meta Pixel, only behind a consent banner** that the factory builds itself. They set cookies and profile visitors, so in the EU and Spain (ePrivacy, LSSI-CE art. 22.2) nothing of them may load before the visitor says yes. Use them when the customer runs Google or Meta ads, or needs GA4's reports.

**The banner, the privacy texts and the checks support compliance and are not legal advice.** A lawyer should review the texts before the landing goes live in production.

## What the owner needs from the customer

The IDs below appear in the page source, so they are not secrets, but they belong to the customer's own accounts: the factory never invents, guesses or reuses one, and the brief can never list them in `assumed`. `/brief-intake` asks "Do you want visit statistics? Do you run Google or Meta ads?".

| Brief field | What it is | Where to find it |
| --- | --- | --- |
| `analytics.cloudflareToken` | Cloudflare Web Analytics site token (32 hexadecimal characters) | Cloudflare dashboard > Analytics & Logs > Web Analytics > Add a site > enter the domain > choose the **manual** JavaScript setup; copy the `token` value from the snippet (`data-cf-beacon='{"token": "…"}'`). |
| `analytics.ga4` | GA4 measurement ID (`G-` and 4 to 12 capitals or digits) | Google Analytics > Admin > Data streams > the web stream > "Measurement ID". An old `UA-` ID does not work. |
| `analytics.metaPixel` | Meta Pixel (dataset) ID, 15 or 16 digits | Meta Events Manager > Data sources > the pixel or dataset > its ID. |

The brief must agree with itself: `legal.processing.analytics` is `cookies` with GA4 or Meta and `cookieless` with the token alone (validation names the mismatch). GA4 or Meta need `legal.markets`, because the privacy policy must exist and name them. A prospect brief cannot have GA4 or Meta: nobody can consent for the business yet.

### Cloudflare Pages: use the manual setup

Cloudflare Pages offers an "automatic setup" of Web Analytics that injects the beacon at the edge. **Leave it off.** The injected script is not in the factory's records, and the landing's Content-Security-Policy (which opens `static.cloudflareinsights.com` only when the brief has a token) blocks it, so it would only add a console error. Use the token from the manual setup instead; the factory loads the beacon itself and opens exactly its origins. On Vercel, a VPS or shared hosting the manual setup is the only one anyway.

## How it works

1. `node scripts/analytics.mjs write --site <slug>` writes `sites/<slug>/src/data/analytics.json` from the brief: the three IDs (empty when unused), the consent version (`ga4`, `meta` or `ga4+meta`) and the privacy page path of each locale. `check` exits 1 when the file is stale; a brief without an ID writes nothing. The site never reads `brief.json`.
2. `node scripts/legal.mjs --site <slug> --write` records the providers in `legal.json` (`processing.analyticsProviders`) and the privacy policy gains a "Measurement and cookies" section (see below). GA4 or Meta make the privacy page required for any market.
3. The analytics layer, `src/components/analytics/` (an optional layer like maps and video; `node scripts/site-layers.mjs add analytics --site <slug>` restores it after a prune):
   - `<Analytics config={analytics} />` once on every page. With a token it loads the Cloudflare beacon at once. With GA4 or Meta it renders the consent banner.
   - `<CookieSettingsLink />` in every footer: a "Cookie settings" control that reopens the banner.
4. `astro.config.mjs` reads `src/data/analytics.json` and adds only the origins each enabled provider needs to the Content-Security-Policy:

| Provider | `script-src` | `connect-src` | `img-src` |
| --- | --- | --- | --- |
| Cloudflare | `https://static.cloudflareinsights.com` | `https://cloudflareinsights.com` | |
| GA4 | `https://www.googletagmanager.com` | `https://*.google-analytics.com`, `https://*.analytics.google.com`, `https://www.googletagmanager.com` | the same |
| Meta | `https://connect.facebook.net` | `https://www.facebook.com` | `https://www.facebook.com` |

`connect-src` keeps `'self'` and shares one directive with the forms layer's Web3Forms origin; `img-src` keeps `'self' data:`. A site without the file gains nothing. Never `'unsafe-inline'` in `script-src`, never a provider `<script>` written into a page: the layer's `client.ts` creates every third-party script, so the built HTML has none (GA and Meta serve unversioned files, so they could not carry SRI anyway). `client.ts` spells out no host: `<Analytics />` renders the script URLs (from `scripts.ts`) as the beacon's `data-cf-src` and as inert `data-consent-src` placeholders for GA4 and Meta, which the report's `legal-cookies` treats as gated ("verify the consent mechanism").

## What the banner does

- **First visit, no stored choice:** a non-modal box at the foot of the screen with a short text naming the providers in use and a link to the privacy policy, and three buttons. "Accept all" and "Reject all" look the same (equal weight); "Settings" opens one switch per category in use, both off: **Analytics** (Google Analytics) and **Advertising** (Meta Pixel), and "Save choices". The page stays usable behind it (no cookie wall). It does not steal keyboard focus on the first visit; reopened from "Cookie settings" it moves focus to its heading, Escape closes it and focus returns to the control. No animation under reduced motion.
- **Before a choice, and after "Reject all":** nothing from Google or Meta is requested and no `_ga` or `_fbp` cookie is set. The Cloudflare beacon (when configured) loads regardless: it sets no cookie.
- **After consent:** GA4 loads only with Analytics (basic consent mode: gtag is not loaded before consent; then `consent default` denied and `consent update` granted for `analytics_storage`, and for `ad_storage`, `ad_user_data` and `ad_personalization` only with Advertising). The Meta Pixel loads only with Advertising.
- **The record:** `localStorage['lf-consent'] = { version, date, categories: { analytics, advertising } }`, written only after a choice and classified as strictly necessary (it only remembers the choice). A record with another version (the site added or removed a provider) shows the banner again. Blocked storage counts as no choice: the banner shows and nothing loads.
- **Withdrawing** is as easy as giving: "Cookie settings", then "Reject all" or the switches. The layer stores the new choice, tells a loaded gtag (`consent update` denied) and fbq (`consent revoke`), and deletes the `_ga`, `_ga_<id>`, `_gid` and `_fbp` cookies on the site's domain and its parents. Scripts already running stay until the page is left; the next page loads nothing.
- **Without JavaScript** nothing loads, nothing is stored, and neither the banner nor "Cookie settings" shows.
- Texts in English and Spanish (`texts.ts`); other languages show English until translated.

## The privacy policy

With analytics in the brief, `<PrivacyPolicy />` adds "Measurement and cookies" (`en` and `es`):

- Cloudflare Web Analytics (Cloudflare, Inc.): no cookies, aggregate visit data, legitimate interest.
- Google Analytics 4 (Google Ireland Limited): only with consent; cookies `_ga` and `_ga_<id>`, up to 2 years; possible transfer to the United States under the EU-US Data Privacy Framework.
- Meta Pixel (Meta Platforms Ireland Limited): only with consent; cookie `_fbp`, 90 days; to measure and target ads; possible transfer to the United States under the EU-US Data Privacy Framework.
- A cookie list (name, who sets it, purpose, duration; `lf-consent` first) and how to change or withdraw the choice ("Cookie settings" at the foot of every page).

## Checks

- **QA** (`npm run qa -- --site <slug>`): every browser context answers requests to Google Analytics, Meta and Cloudflare Web Analytics locally (an empty script, or 204), and Lighthouse's Chrome cannot resolve those hosts, so QA never contacts them. The `consent` group (`--skip consent`): the first load of every page requests no GA or Meta host and sets no `_ga*`, `_gid` or `_fbp` cookie (`consent-first-load`); on a page with the banner, "Reject all" in a fresh context leaves no such request or cookie and stores the choice (`consent-reject`), and "Accept all" in another fresh context requests the configured provider scripts (`consent-accept`). Results in `pages[].consent`.
- **Report** (`npm run report`): `legal-consent` applies when `analytics.json` or `legal.json` declares GA4 or Meta. It fails when a page other than `404.html` lacks the banner, the reject control or "Cookie settings", when a switch is pre-checked, or when no privacy page names each provider; otherwise it warns "verify the consent mechanism" (the report reads markup; QA clicks through it). `legal-cookies` still fails any tracker loaded without consent.
- **Final check** (`check-landing`, rule `analytics`, only with an ID in the brief): `analytics.json` current, the layer present and imported, the banner and "Cookie settings" on every page but `404.html` for GA4 or Meta, the beacon on every page for a token, the privacy page naming each provider.

Tests and CI never contact Google, Meta or Cloudflare. The first real check of a landing's statistics is the owner's: open the published page in a private window, accept, and see the visit in the provider's real-time view.

## The starter demo

`/analytics/` (and `/analytics/privacy/`) is a `noindex` demo with fake IDs (`G-DEMO000000`, `000000000000000`) and no Cloudflare token, so nothing is requested at load. The starter has no `src/data/analytics.json`, so its CSP is unchanged; the two demo pages add the GA4 and Meta origins to their own policy with Astro's CSP runtime API. Delete the folder in a real landing (`new-site` never copies pages).

## Out of scope

Google Tag Manager containers, other analytics or ad providers, Google signals and remarketing audiences, server-side tagging, consent records kept on a server, IAB TCF, A/B tests, and judging whether a market needs more than this banner.
