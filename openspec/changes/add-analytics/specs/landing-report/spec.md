## ADDED Requirements

### Requirement: Consent mechanism item
The report SHALL have a `legal-consent` item (area legal) for a site whose `analytics.json` or `legal.json` declares GA4 or the Meta Pixel, and it SHALL be `na` for any other site.

#### Scenario: Site without GA4 or Meta
- **WHEN** a site has no `analytics.json` or only a Cloudflare token
- **THEN** `legal-consent` is `na`

### Requirement: Consent markup on every page
`legal-consent` SHALL fail when a built page other than `404.html` lacks the banner markup, the reject control or the "Cookie settings" control, when a category switch is pre-checked, or when no privacy page names each declared provider; otherwise it SHALL warn "verify the consent mechanism".

#### Scenario: Pre-checked switch
- **WHEN** a built page's analytics switch has `checked`
- **THEN** `legal-consent` fails naming the page

#### Scenario: Complete markup
- **WHEN** every page has the banner, the reject control and the settings control and the privacy page names Google Analytics
- **THEN** `legal-consent` warns "verify the consent mechanism"

### Requirement: Consent storage is essential
`lf-consent` SHALL be in the default `essentialStorageKeys`.

#### Scenario: Stored choice
- **WHEN** QA's privacy record lists the local storage key `lf-consent`
- **THEN** `legal-cookies` does not report it
