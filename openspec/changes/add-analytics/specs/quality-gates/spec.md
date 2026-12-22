## ADDED Requirements

### Requirement: Analytics hosts never contacted
QA SHALL answer every request to a Google Analytics, Meta or Cloudflare analytics host with an empty local response in its browser contexts and SHALL keep Lighthouse from resolving those hosts.

#### Scenario: Beacon on a page
- **WHEN** a page under QA injects the Cloudflare beacon
- **THEN** the request is answered locally and nothing reaches Cloudflare

### Requirement: Consent checks
QA SHALL run a `consent` group (`--skip consent`): the first load of every page SHALL request no GA or Meta host and set no `_ga*` or `_fbp` cookie; on a page with the consent banner, "Reject all" in a fresh context SHALL leave no such request or cookie and "Accept all" in another fresh context SHALL request the configured provider scripts. Results SHALL be recorded in `pages[].consent`.

#### Scenario: Tracker before consent
- **WHEN** a page requests `www.googletagmanager.com` at first load
- **THEN** QA fails `consent-first-load` naming the host

#### Scenario: Accept loads the providers
- **WHEN** "Accept all" is clicked on a page whose banner declares GA4
- **THEN** QA records the intercepted GA4 script request and the accept check passes
