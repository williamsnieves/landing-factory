## ADDED Requirements

### Requirement: Analytics IDs in the brief
The brief SHALL accept an optional `analytics` object with `cloudflareToken` (32 hexadecimal characters), `ga4` (`G-` and 4 to 12 capitals or digits) and `metaPixel` (15 or 16 digits); unknown keys SHALL fail and none of the three SHALL be listed in `assumed`. Older briefs SHALL stay valid.

#### Scenario: Assumed ID
- **WHEN** `assumed` lists `analytics.metaPixel`
- **THEN** validation fails saying the ID cannot be assumed

#### Scenario: Malformed measurement ID
- **WHEN** `analytics.ga4` is `UA-12345-1`
- **THEN** validation fails on `analytics.ga4`

### Requirement: Analytics agree with the processing answer
`legal.processing.analytics` SHALL be `cookies` when GA4 or Meta is set and `cookieless` when only the token is set, and GA4 or Meta SHALL require `legal.markets`.

#### Scenario: Mismatch with the processing answer
- **WHEN** a brief has `analytics.ga4` and `legal.processing.analytics: "cookieless"`
- **THEN** validation fails on `legal.processing.analytics` saying it must be `cookies`

### Requirement: Analytics questions only when needed
`brief missing` SHALL ask for the IDs only when `legal.processing.analytics` calls for them, `summary` SHALL show them, and `/brief-intake` SHALL ask about visit statistics and ads without assuming.

#### Scenario: Asked only when needed
- **WHEN** `legal.processing.analytics` is `cookies` and the brief has no GA4 or Meta ID
- **THEN** `brief missing` lists `analytics.ga4` and `analytics.metaPixel`
