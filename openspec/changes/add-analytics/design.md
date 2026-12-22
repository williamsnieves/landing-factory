# Design: add-analytics

Owner decision 2026-12-22: cookieless analytics (Cloudflare Web Analytics) for any landing; Google Analytics 4 and the Meta Pixel only behind a consent banner the factory builds. The banner, the texts and the checks support compliance and are not legal advice.

## 1. Brief

`analytics` (optional object, unknown keys fail):

| Key | Format | Meaning |
| --- | --- | --- |
| `cloudflareToken` | 32 hex characters | the Web Analytics site token (manual setup) |
| `ga4` | `^G-[A-Z0-9]{4,12}$` | the GA4 measurement ID |
| `metaPixel` | 15 or 16 digits | the Meta Pixel (dataset) ID |

Cross-field rules, each naming the field:

- None of the three, nor `analytics` itself, may be listed in `assumed` (like `forms[].accessKey`). They are public by design (they appear in the page source) and are not secrets, but they are the customer's own accounts: never invented.
- `legal.processing.analytics` must agree: `cookies` when `ga4` or `metaPixel` is set, `cookieless` when only the token is set. The message names the expected value.
- `ga4` or `metaPixel` need `legal.markets` (a privacy policy must exist and name them).
- A prospect brief (`prospect.status: "prospect"`) refuses `ga4` and `metaPixel` ("a prospect cannot consent"); a Cloudflare token is allowed (it collects no personal data and sets no cookie), though a prospect page rarely needs one.
- `brief missing` asks for `analytics.cloudflareToken` when `legal.processing.analytics` is `cookieless`, and for `analytics.ga4` and `analytics.metaPixel` when it is `cookies` and neither is set. A brief without the section, or answering `none`, gets no question. `emptyBrief()` leaves the section out (opt-in, like `prospect`), so `brief init` output is unchanged.

## 2. `analytics.json`

A separate script (`scripts/analytics.mjs write|check --site <slug>`), not an extension of `legal.mjs`: the Cloudflare token works without any legal market (a cookieless site may have no legal pages), and a separate file keeps `legal.json` unchanged for every site without analytics. Shape:

```json
{
  "version": 1,
  "language": "es",
  "cloudflareToken": "…",
  "ga4": "G-…",
  "metaPixel": "…",
  "consentVersion": "ga4+meta",
  "privacyPath": "/privacidad/",
  "locales": [{ "locale": "es", "privacyPath": "/privacidad/" }, { "locale": "en", "privacyPath": "/en/privacy/" }]
}
```

Empty strings for providers not used. `consentVersion` is the sorted list of consent-gated providers: adding or removing GA4 or Meta changes it, and a stored choice with another version is asked again. `locales` only on a multi-locale brief (paths from `localePages` of `legal.mjs`). A brief with no provider writes nothing (`state: none`); a file left behind is stale. Output is stable under Prettier (the serializer of `legal.mjs`).

Shared constants (`PROVIDERS`: label, consent category, CSP origins, request hosts, cookie names; `CONSENT_STORAGE_KEY = 'lf-consent'`) live in `scripts/lib/analytics.mjs`, read by the writer, `legal.mjs`, the report, QA and `check-landing`. `astro.config.mjs` cannot import from `scripts/` (sites are exported without it), so it keeps its own copy of the origins; a test asserts both agree.

## 3. Layer

`src/components/analytics/`: `Analytics.astro`, `CookieSettingsLink.astro`, `client.ts`, `texts.ts`, `types.ts`. Optional like maps and video: `new-site` copies it, `site-layers.mjs` prunes it when nothing imports it, `add analytics` restores it, `knip.json` lists `client.ts` as an entry.

- `<Analytics config locale? />` renders one `<div data-analytics>` carrying the configuration in `data-*` attributes (the token and IDs are public), and, when GA4 or Meta is set, the banner `<section data-consent-banner role="region" aria-label hidden>`. The site places it once per page (in its own layout or after the footer of each page) and passes the imported `src/data/analytics.json`; the site never imports `brief.json`.
- `<CookieSettingsLink locale? class? />` renders `<button type="button" data-consent-open hidden>` for the footer. It is a button (it opens a panel, it navigates nowhere) styled as a link; `client.ts` unhides it. Without JavaScript nothing loads and nothing is stored, so neither the banner nor the link shows.
- **Banner.** First layer: a short text naming the providers and linking the privacy page, and three buttons. "Accept all" and "Reject all" share the same classes (equal weight); "Settings" opens a second layer with one switch (`<input type="checkbox" role="switch">`) per category in use (analytics for GA4, advertising for Meta), unchecked, and "Save choices". No form element (nothing is submitted), no cookie wall: the banner is a fixed, non-modal region at the bottom (at most 70 % of the viewport high, scrolls inside), the page stays usable behind it. It does not steal focus on the first visit; when reopened from the link it moves focus to its heading and returns focus to the link after a choice; Escape closes a reopened banner. Motion only under `prefers-reduced-motion: no-preference`. No dark patterns: no pre-checked box, no countdown, no confirmshaming ("Reject all" is plain).
- **Storage.** `localStorage['lf-consent'] = { version, date, categories: { analytics, advertising } }`, written only after a choice. The key is classified as essential storage (it only records the choice). A missing, unreadable or other-version entry shows the banner. Storage that throws counts as no choice and the banner shows on every page; nothing loads.
- **Loading.** All third-party scripts are created by `client.ts` (an Astro-processed module script, never `is:inline`, no `set:html`), so the built HTML has no third-party `<script src>` and the report's SRI rule is untouched (GA and Meta serve unversioned files, so SRI is impossible anyway).
  - Cloudflare: `https://static.cloudflareinsights.com/beacon.min.js` with `data-cf-beacon='{"token":"…"}'`, at load, without consent.
  - GA4 in basic consent mode: nothing before consent. On analytics consent `client.ts` defines `dataLayer` and `gtag`, pushes `consent default` (everything denied), then `consent update` with `analytics_storage: granted` (and `ad_storage`, `ad_user_data`, `ad_personalization` granted only with advertising consent), `js` and `config`, then injects `https://www.googletagmanager.com/gtag/js?id=…`.
  - Meta: on advertising consent the standard `fbq` stub (queue, `callMethod`), `init` and `PageView`, then `https://connect.facebook.net/en_US/fbevents.js`.
- **Withdrawal.** Choosing less than before stores the choice, sends `consent update` denied to a loaded gtag and `consent revoke` to a loaded fbq, and deletes the `_ga`, `_ga_*`, `_gid` and `_fbp` cookies on the host and each parent domain it can (expired `document.cookie` writes). Scripts already running are not unloaded; the next page load loads nothing. "Withdrawing is as easy as giving": the same banner, one click.

## 4. CSP

Astro's `security.csp` (verified against `astro@7.4.0` types): `directives` are raw strings; `scriptDirective.resources` replaces Astro's default `'self'`, so it lists `'self'` first. Per provider:

| Provider | script-src | connect-src | img-src |
| --- | --- | --- | --- |
| Cloudflare | `https://static.cloudflareinsights.com` | `https://cloudflareinsights.com` | |
| GA4 | `https://www.googletagmanager.com` | `https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com` | same as connect-src |
| Meta | `https://connect.facebook.net` | `https://www.facebook.com` | `https://www.facebook.com` |

`connect-src` is merged with the Web3Forms origin of the forms layer into one directive (`'self'` first; two directives of the same name would leave the second ignored). The starter's policy has no `default-src`, `img-src` or `connect-src`, so adding one narrows it: `img-src` therefore keeps `'self' data:` besides the provider origins, and `connect-src` keeps `'self'`. Never `'unsafe-inline'` in `script-src`. Google signals (doubleclick, google.com) are not enabled by the factory, so their origins are not opened; a browser blocks such a request and reports it, nothing breaks.

The starter has no `src/data/analytics.json`, so its policy gains nothing. The `/analytics/` demo page (noindex, fake IDs `G-DEMO000000` and `000000000000000`, no Cloudflare token so nothing is requested at load) adds the GA4 and Meta origins to its own page through Astro's CSP runtime API (`Astro.csp.insertScriptResource`, `insertDirective`); the accept flow is exercised in tests with every provider host intercepted.

Cloudflare Pages' "automatic setup" of Web Analytics injects a beacon at the edge: our CSP (no Cloudflare origin unless the token is in the brief) would block it, and it bypasses the factory's records. `docs/analytics.md` tells the owner to use the manual (token) setup and leave automatic injection off.

## 5. Legal

`legal.mjs` adds `processing.analyticsProviders` (`cloudflare`, `ga4`, `meta`, in that order) only when the brief has a provider, so the `legal.json` of every existing site is unchanged. GA4 or Meta also add `privacy` to `pages` even for a market without a rule set (a US-only page): the banner links it and the report requires it to name the providers. The privacy policy (`en`, `es`) gets a "Measurement and cookies" section: one paragraph per provider (Cloudflare, Inc.: no cookies, aggregate visit data; Google Ireland Limited: `_ga`, `_ga_<id>`, up to 2 years, transfer to the US under the EU-US Data Privacy Framework, only with consent; Meta Platforms Ireland Limited: `_fbp`, 90 days, US transfer, only with consent, to measure and target ads), a cookie list (name, provider, purpose, duration; `lf-consent` in local storage, the choice itself) and how to change the choice ("Cookie settings" at the foot of every page). The components still say they are not legal advice.

## 6. Checks

- **Report `legal-consent`** (area legal, `scripts/report/legal-consent.mjs`): applies when `src/data/analytics.json` or `processing.analyticsProviders` of `legal.json` declares GA4 or Meta; `na` otherwise. Fails, per built page except `404.html`, a missing `[data-consent-banner]`, a missing reject control (`[data-consent-reject]`), a missing "Cookie settings" control (`[data-consent-open]`), a category switch with `checked`; fails when no privacy page exists or one does not name each declared provider ("Google Analytics", "Meta"). Otherwise `warn`, "verify the consent mechanism" (the report reads markup; QA exercises it). `legal-cookies` is unchanged and still fails an unconditional tracker. `lf-consent` joins the default `essentialStorageKeys`; `cloudflareinsights.com` (the beacon's collection host) joins the cookieless hosts.
- **QA.** Every browser context QA opens routes the provider hosts (`googletagmanager.com`, `google-analytics.com`, `analytics.google.com`, `doubleclick.net`, `connect.facebook.net`, `facebook.com`, `cloudflareinsights.com` and subdomains) to an empty answer (an empty script for scripts, 204 otherwise), and Lighthouse's Chrome resolves them to nothing (`--host-resolver-rules`), so QA never contacts Google, Meta or Cloudflare. Group `consent` (`--skip consent`): the 1440 px first load of every page must request no GA or Meta host and set no `_ga*`/`_fbp` cookie (`consent-first-load`); a page with `[data-consent-banner]` is then loaded in a fresh context where "Reject all" is clicked (no GA or Meta request, no such cookie, the choice stored, `consent-reject`) and in another fresh context where "Accept all" is clicked (the configured provider scripts are requested, `consent-accept`). Results go to `pages[].consent` (`firstLoad`, `reject`, `accept`, with hosts and cookie names, never values).
- **check-landing `analytics`** (only when the brief has an `analytics` provider): `analytics.json` current, the layer present (not pruned) and imported, the consent banner on every built page except `404.html` when GA4 or Meta is set (and the beacon configuration when the token is set), the privacy page names each provider.

## 7. Generation and docs

The `new-landing` skill places `<Analytics />` once per page and `<CookieSettingsLink />` in every footer when the brief has `analytics`, runs `analytics.mjs write`, and lets prune remove the layer otherwise. `/brief-intake` asks "Do you want visit statistics? Do you run Google or Meta ads?" without assuming. `docs/analytics.md` is the owner's guide.

## Decisions taken during implementation

- **The demo's CSP is added in the page frontmatter.** Astro's CSP runtime API (`Astro.csp.insertScriptResource`, `insertDirective`) only took effect when called from the page itself, not from a child component, so `src/pages/analytics/_demo.ts` exports `addDemoCsp(Astro.csp)` and both demo pages call it. The demo's origins are a copy of GA4's and Meta's `script-src` and `connect-src`; the starter's other pages keep their policy byte for byte.
- **`astro.config.mjs` exports `ANALYTICS_ORIGINS`, `analyticsOrigins(file?)` and `cspDirectives({ legalFile, analyticsFile })`** (default paths: the site's own `src/data/`) so the tests can feed fixtures and compare the table with `PROVIDERS`. A named export from the config file does not change what Astro reads (the default export).
- **Switches are `<input type="checkbox" role="switch">` with a separate `<label for>` and an `aria-describedby` help text**, not a label wrapping the input: the accessibility lint wants a label with its own text. No `<form>` element (nothing is submitted), and the region is a `<section aria-label>` (an explicit `role="region"` is redundant for the lint).
- **The first-load rule belongs to the `consent` group** (`--skip consent` skips it too) and reads the 1440 px privacy record of the layout pass, so it costs no extra page load. A page that sets `_ga` at first load now fails QA; the existing privacy-record test runs with `--skip consent` because it is about the record, not the verdict.
- **QA intercepts through a `Proxy` around the Playwright browser** whose `newContext` adds the routes, so every existing check group (scenes, video, reduced motion) is covered without touching them. Lighthouse runs its own Chrome through chrome-launcher, which has no request interception: `--host-resolver-rules` maps every provider host to `~NOTFOUND`.
- **QA fixtures** (`tests/fixtures/qa/consent-ok`, `consent-leaks`) are plain HTML with a small inline stand-in for the layer, like the other QA fixtures; the real layer is exercised in a browser by `tests/analytics-layer.test.mjs` on the built starter demo and by `npm run qa` on the starter.
- **`check-landing` `analytics` also checks the beacon** (`data-cf-token` on every page) for a Cloudflare token, and checks a privacy page for a token-only site only when one exists (cookieless measurement needs no page).
- **The script URLs live in the markup, not in `client.ts`.** Astro inlines the small bundled module, and the report's inline-script scan reads a known tracker URL there as an unconditional load (`legal-cookies` failed the demo). Like the maps layer, `client.ts` now spells out no host: `<Analytics />` renders the URLs from `scripts.ts` as `data-cf-src` (the cookieless beacon) and as inert `data-consent-src` placeholders with `data-consent="analytics"` or `"advertising"` (GA4, Meta), the documented gated form, so `legal-cookies` warns "verify the consent mechanism" and `legal-third-party` leaves them to it. The URLs are the same; only where they are written changed.
- **Starter builds in tests are serialized.** `tests/analytics-layer.test.mjs` and `tests/csp.test.mjs` both build the starter, and test files run in parallel; two builds of one project race on its `.astro/` files, so `tests/starter-build.mjs` holds a lock folder around each build.
- **The "Cookie settings" control is hidden until `client.ts` runs**: without JavaScript nothing is stored, so there is nothing to change and a dead button would confuse.

## Risks

- Google and Meta change their scripts and endpoints; the CSP table may need new origins. A blocked request shows up as a CSP violation in the browser console, not as a broken page.
- The cookie deletion cannot remove cookies set on a domain the page cannot write (none for first-party GA/Meta cookies on the landing's own domain).
- The report and QA read the markup and a scripted click path; whether the texts are adequate for a given market is a lawyer's call.
