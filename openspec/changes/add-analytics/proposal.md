# Proposal: add-analytics

## Why

The owner wants to measure traffic on the landings he sells and to run Google and Meta ads for them (owner decision 2026-12-22). Today the factory has no analytics at all: the brief only records whether analytics are `none`, `cookieless` or `cookies`, the report fails any tracker loaded without consent and a consent banner was explicitly out of scope. In the EU and Spain (ePrivacy, LSSI-CE art. 22.2) nothing non-essential may be stored or read on the visitor's device before consent, so Google Analytics 4 and the Meta Pixel need a real consent mechanism, while a cookieless service needs none.

## What Changes

- **Two ways to measure.** Cookieless analytics for any landing with **Cloudflare Web Analytics** (a site token, no cookies, no banner). **Google Analytics 4 and the Meta Pixel** only behind a consent banner the factory builds itself: nothing of either loads before the visitor accepts the matching category.
- **Brief.** A new optional `analytics` object (`cloudflareToken`, `ga4`, `metaPixel`), never assumed, that must agree with `legal.processing.analytics`; GA4 or Meta need a legal market and are refused on a prospect brief. `brief missing`, `summary` and `/brief-intake` ask for and show them.
- **Data file.** `scripts/analytics.mjs write|check --site <slug>` writes `src/data/analytics.json` from the brief (providers, consent version, privacy page path per locale), so the site never imports `brief.json`.
- **Layer.** `src/components/analytics/` (an optional layer like maps and video): `<Analytics config />` injects the Cloudflare beacon without consent and renders the consent banner when GA4 or Meta is set; `<CookieSettingsLink />` reopens it from the footer. `client.ts` injects every third-party script (no third-party `<script src>` in the HTML), stores the choice in `localStorage` (`lf-consent`, with categories, a version and the date) and removes `_ga*` and `_fbp` when consent is withdrawn. Texts in `en` and `es`. Starter demo `/analytics/` (noindex, fake IDs).
- **CSP.** `astro.config.mjs` reads `src/data/analytics.json` and adds only the origins each enabled provider needs; a site without the file gains nothing.
- **Legal.** `legal.mjs` records the providers in `legal.json` and makes the privacy policy required for GA4 or Meta; the privacy policy names Cloudflare, Google and Meta (cookies, retention, US transfer under the EU-US Data Privacy Framework, consent) and how to change the choice.
- **Checks.** Report item `legal-consent`; QA records `pages[].consent` and a new `consent` group (first load, reject, accept, with every provider host intercepted); `check-landing` rule `analytics`; `lf-consent` is essential storage.
- **Docs.** `docs/analytics.md`, CLAUDE.md, `docs/legal.md`, the `new-landing` and `brief-intake` skills. The consent banner leaves "Out of scope".

## Capabilities

### New Capabilities

- `analytics-consent`: the brief's analytics IDs, `analytics.json`, the analytics layer (beacon, banner, consent storage, withdrawal), its CSP and its checks.

### Modified Capabilities

- `brief-intake`: the `analytics` section and its rules.
- `legal-compliance`: providers in `legal.json`, privacy texts, the consent banner in scope.
- `landing-report`: the `legal-consent` item and `lf-consent` as essential storage.
- `quality-gates`: the QA `consent` group and the first-load rule.
- `code-quality`: the analytics layer in `site-layers.mjs` and `knip.json`.
- `landing-generation`: the build uses the layer when the brief has analytics; the `analytics` rule of `check-landing`.
- `prospect-landings`: a prospect brief refuses GA4 and the Meta Pixel.

## Impact

- **Code:** `scripts/lib/brief-schema.mjs`, new `scripts/lib/analytics.mjs` and `scripts/analytics.mjs`, `scripts/legal.mjs`, `scripts/report/legal-consent.mjs`, `scripts/report/legal-rules.mjs`, `scripts/landing-report.mjs`, `scripts/qa.mjs`, new `scripts/qa/consent-checks.mjs`, `scripts/qa/lighthouse.mjs`, `scripts/check-landing.mjs`, `scripts/site-layers.mjs`, `scripts/new-site.mjs`, `src/components/analytics/`, `src/components/legal/`, `src/pages/analytics/`, `astro.config.mjs`, `knip.json`.
- **Tests:** brief validation, the `analytics.json` writer, CSP origins per provider, the report item, the QA consent group with intercepted hosts, the `check-landing` rule, layer prune and add, the starter demo in a browser.
- **Dependencies:** none. Tests and CI never contact Google, Meta or Cloudflare.
- **No existing site changes.**
