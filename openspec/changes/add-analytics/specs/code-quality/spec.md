## ADDED Requirements

### Requirement: Analytics layer is optional
`new-site` SHALL copy `src/components/analytics/` into every new site, `site-layers.mjs` SHALL prune it when nothing outside it imports it, restore it with `add analytics` and report it in `check`, and `knip.json` SHALL list its `client.ts` as an entry.

#### Scenario: Unused layer
- **WHEN** a site holds the analytics layer and no page imports it
- **THEN** `site-layers.mjs check` fails naming it and `prune` removes it
