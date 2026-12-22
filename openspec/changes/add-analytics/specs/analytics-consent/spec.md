## ADDED Requirements

### Requirement: Analytics data from the brief
The factory SHALL write `src/data/analytics.json` from the brief's `analytics` section with `scripts/analytics.mjs write --site <slug>` (the Cloudflare token, the GA4 measurement ID, the Meta Pixel ID, a consent version and the privacy page path of each locale), SHALL report it stale with `--check`, and the site SHALL read only that file, never `brief.json`.

#### Scenario: Write and check
- **WHEN** a brief has `analytics.ga4` and `analytics.write` runs, then the brief adds `metaPixel`
- **THEN** the file names the measurement ID and consent version `ga4`, and `--check` exits 1 until it is written again with version `ga4+meta`

#### Scenario: No provider
- **WHEN** the brief has no `analytics` provider
- **THEN** nothing is written and a file left behind is reported stale

### Requirement: Cookieless analytics without consent
A site with a Cloudflare Web Analytics token SHALL load the Cloudflare beacon from its module script without a banner and without setting cookies, and its CSP SHALL allow only `https://static.cloudflareinsights.com` in `script-src` and `https://cloudflareinsights.com` in `connect-src` for it.

#### Scenario: Token only
- **WHEN** `analytics.json` has only a Cloudflare token
- **THEN** the pages show no consent banner and the beacon is requested at load

### Requirement: Consent before Google Analytics and Meta
A site with GA4 or the Meta Pixel SHALL show a consent banner on the first visit and SHALL load nothing from Google before analytics consent and nothing from Meta before advertising consent. Without JavaScript nothing SHALL load and no banner SHALL show.

#### Scenario: First load
- **WHEN** a page with GA4 and Meta loads without a stored choice
- **THEN** the banner is visible and no request goes to a Google or Meta host and no `_ga` or `_fbp` cookie is set

#### Scenario: Reject all
- **WHEN** the visitor clicks "Reject all"
- **THEN** the choice is stored and still no Google or Meta request is made

#### Scenario: Accept all
- **WHEN** the visitor clicks "Accept all"
- **THEN** the layer requests the GA4 and Meta scripts and grants Consent Mode v2 `analytics_storage` (and the ad signals only with advertising consent)

### Requirement: A fair banner
The banner SHALL offer "Accept all" and "Reject all" with equal weight on its first layer and a settings layer with one unchecked switch per category in use, SHALL name the providers and link the privacy page, SHALL not block the page, and SHALL be usable with the keyboard, at 375 px and under reduced motion.

#### Scenario: Settings layer
- **WHEN** the visitor opens "Settings"
- **THEN** the analytics and advertising switches are shown unchecked

#### Scenario: Narrow screen
- **WHEN** the banner shows at 375 px
- **THEN** the page has no horizontal overflow and its content stays reachable behind the banner

### Requirement: Stored choice, versioned and withdrawable
The choice SHALL be stored in `localStorage` under `lf-consent` with the categories, a version and the date; a different version (providers added or removed) SHALL ask again; a persistent "Cookie settings" control SHALL reopen the banner on every page, and withdrawing consent SHALL stop future loading and delete the `_ga*` and `_fbp` cookies the page can delete.

#### Scenario: Withdraw
- **WHEN** a visitor who accepted opens "Cookie settings" and rejects
- **THEN** the stored choice denies both categories, the `_ga` and `_fbp` cookies are gone and the next load requests no Google or Meta host

#### Scenario: New provider
- **WHEN** the stored choice has version `ga4` and the site now uses `ga4+meta`
- **THEN** the banner shows again

### Requirement: Only the needed CSP origins
`astro.config.mjs` SHALL read `src/data/analytics.json` and add to the CSP only the origins each enabled provider needs, never `'unsafe-inline'` in `script-src`, and nothing for a site without the file. The built HTML SHALL contain no third-party `<script src>` from the layer.

#### Scenario: GA4 only
- **WHEN** a site's `analytics.json` has only GA4
- **THEN** `script-src` adds `https://www.googletagmanager.com` and no Meta or Cloudflare origin

#### Scenario: Site without analytics
- **WHEN** a site has no `analytics.json`
- **THEN** its CSP is exactly what it was before this change

### Requirement: Analytics final check
`check-landing` SHALL run an `analytics` rule when the brief has an analytics provider: `analytics.json` current, the analytics layer present and imported, the consent banner on every built page except `404.html` when GA4 or Meta is set, and the privacy page naming each provider.

#### Scenario: Banner missing on a page
- **WHEN** the brief has GA4 and a built page other than `404.html` has no `data-consent-banner`
- **THEN** `check-landing` fails the `analytics` rule naming the page
