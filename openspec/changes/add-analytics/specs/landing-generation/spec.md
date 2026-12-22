## ADDED Requirements

### Requirement: Analytics during generation
When the brief has an `analytics` provider, the build SHALL run `node scripts/analytics.mjs write --site <slug>`, place `<Analytics />` once on every page and `<CookieSettingsLink />` in every footer when GA4 or Meta is set; otherwise the layer SHALL be pruned. The final check SHALL run the `analytics` rule.

#### Scenario: Brief without analytics
- **WHEN** the brief has no `analytics` section
- **THEN** the build prunes the analytics layer and writes no `analytics.json`
