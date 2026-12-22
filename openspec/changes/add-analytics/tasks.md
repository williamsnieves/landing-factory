# Tasks: add-analytics

## 1. Brief and data

- [x] 1.1 `analytics` in `scripts/lib/brief-schema.mjs` (formats, never assumed, agreement with `legal.processing.analytics`, legal market, prospect refusal, `missing`, `summary`). Verify: brief tests.
- [x] 1.2 `scripts/lib/analytics.mjs` (providers, origins, hosts, cookie names, storage key) and `scripts/analytics.mjs write|check`. Verify: writer tests (content, stale, no provider, multi-locale paths, Prettier-stable).
- [x] 1.3 `legal.mjs` records `processing.analyticsProviders` and requires the privacy page for GA4 or Meta; privacy texts `en` and `es`. Verify: legal tests, an unchanged `legal.json` for briefs without analytics.

## 2. Layer and CSP

- [x] 2.1 `src/components/analytics/` (`Analytics.astro`, `CookieSettingsLink.astro`, `client.ts`, `texts.ts`), the `/analytics/` noindex demo. Verify: build, lint, knip entry, browser test of the demo (banner, reject, accept, settings, withdrawal, no-JS, 375 px).
- [x] 2.2 `new-site` copies the layer; `site-layers.mjs` knows `analytics`. Verify: layer tests.
- [x] 2.3 `astro.config.mjs` adds the origins from `src/data/analytics.json`. Verify: CSP origin tests per provider and the starter's unchanged policy.

## 3. Checks

- [x] 3.1 Report `legal-consent`, `lf-consent` essential, `cloudflareinsights.com` cookieless. Verify: report tests.
- [x] 3.2 QA interception, `consent` group, `pages[].consent`, Lighthouse host resolver rules. Verify: QA fixtures and QA on the starter.
- [x] 3.3 `check-landing` `analytics` rule. Verify: tests.

## 4. Generation and docs

- [x] 4.1 `new-landing` and `brief-intake` skills. Verify: skill tests.
- [x] 4.2 `docs/analytics.md`, `docs/legal.md`, CLAUDE.md. Verify: Prettier.
- [x] 4.3 `openspec validate add-analytics --strict`, `npm run format:check`, `npm run lint`, `npm run check`, `npm run check:sites`, `npm run validate:patterns`, `npm run validate:archetypes`, `npm test`, `npm run qa`, `npm run report -- --only static`, one existing site built unchanged. Verify: all pass.
