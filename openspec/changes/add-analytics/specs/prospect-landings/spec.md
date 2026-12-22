## ADDED Requirements

### Requirement: No consent-based analytics on a prospect
A prospect brief (`prospect.status: "prospect"`) SHALL refuse `analytics.ga4` and `analytics.metaPixel`, since nobody can consent for the business yet.

#### Scenario: GA4 on a prospect
- **WHEN** a prospect brief sets `analytics.ga4`
- **THEN** validation fails on `analytics.ga4` saying a prospect cannot consent
