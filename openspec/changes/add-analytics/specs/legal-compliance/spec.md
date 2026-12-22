## ADDED Requirements

### Requirement: Analytics providers in the legal data
`legal.mjs` SHALL record the analytics providers of the brief in `processing.analyticsProviders` of `legal.json` only when there is one, and SHALL require the privacy policy when GA4 or Meta is set; a brief without analytics SHALL produce the same `legal.json` as before.

#### Scenario: GA4 brief for the US only
- **WHEN** a brief with GA4 names only the market `US`
- **THEN** `legal.json` requires the privacy page and lists `ga4` in `processing.analyticsProviders`

#### Scenario: Existing brief
- **WHEN** a brief has no `analytics` section
- **THEN** its `legal.json` is byte for byte what it was

### Requirement: Privacy policy names the analytics providers
The privacy policy SHALL name each provider: Cloudflare Web Analytics (no cookies, aggregate visit data), Google Analytics 4 (Google Ireland Limited, `_ga` and `_ga_<id>` up to 2 years, US transfer under the EU-US Data Privacy Framework, only with consent) and the Meta Pixel (Meta Platforms Ireland Limited, `_fbp` 90 days, US transfer, only with consent), with a cookie list and how to change the choice.

#### Scenario: Meta Pixel in Spanish
- **WHEN** the privacy policy of a Spanish page with a Meta Pixel is rendered
- **THEN** it names Meta Platforms Ireland Limited, the `_fbp` cookie and the "Configuración de cookies" control

### Requirement: Consent banner in scope
The factory SHALL provide its own consent banner for the cookie-setting analytics it supports (GA4 and the Meta Pixel) and SHALL keep preferring cookieless analytics, which need no banner.

#### Scenario: Cookieless landing
- **WHEN** a landing uses only Cloudflare Web Analytics
- **THEN** no banner is rendered and `legal-cookies` passes
