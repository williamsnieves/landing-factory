# Making the factory repository private

A checklist for turning `williamsnieves/landing-factory` from public to private. The owner changes the visibility on GitHub (Settings, General, Danger Zone, Change visibility); the Claude GitHub App cannot. Nothing here changes DNS or deploys anything.

Checked on 2026-12-06: the exported landing repositories (`williamsnieves/tupathdigital`, `williamsnieves/personal-brand`) are already private, so only the factory changes.

## Before the switch

1. **Contact URL in the outgoing User-Agent.** Four scripts name the public repository as their contact: `scripts/lib/osm-tiles.mjs` (OpenStreetMap tiles), `scripts/find-images.mjs` (Wikimedia Commons and The Met), `scripts/preflight.mjs` and `scripts/report/http.mjs`. The OpenStreetMap tile policy and the Wikimedia User-Agent policy ask for a working contact. A private repository answers 404 to everyone else, so the owner picks a public contact page (for example his own site) and one small change replaces the URL in the four files, `docs/maps.md` and `CLAUDE.md` ("Maps"). Do not put an email address there unless the owner asks for it.
2. **GitHub Actions minutes.** Public repositories run Actions for free; private ones spend the account's monthly allowance (2,000 minutes on the Free plan, 3,000 on Pro). A factory run takes about 10 minutes of wall time over several jobs, and a change to a shared path builds every site in `sites/` that is not exported, each with three Lighthouse runs. Check the plan's allowance under Settings, Billing; if it is tight, keep changes to shared paths rare or reduce the matrix in a separate change.
3. **Branch protection and rulesets.** On the Free plan, branch protection rules and rulesets do not apply to private repositories. The factory has no ruleset today (checked: 0), so nothing is lost; the working agreements (one change per branch and pull request, CI green before the merge) stay a habit, not a GitHub rule.
4. **Secret scanning.** GitHub's free secret scanning and push protection cover public repositories. After the switch, the factory's own guards remain: the report's secret patterns in `npm run report` (run in CI), the export's secret check and the rule that credentials only live in GitHub secrets and the environment.
5. **Links that will stop working for others.** Pull request links in conversations, the README badge or links shared with people outside the account stop resolving for them. Nobody but the owner uses the factory, so this is only a note.

## Not affected

- Cloudflare Pages previews and production of the sites still in the factory (`*.pages.dev` stays public; prospect landings stay `noindex`), the Vercel deploy of the exported repositories, the repository secrets, the Claude GitHub App access and the Pages CMS app (installed on the exported repositories, not on the factory).
- Licenses: the vendored skills (MIT, Apache-2.0) allow private use; keep `third-party-licenses/`.
- Local and cloud sessions: cloning keeps working through the Claude GitHub App.

## After the switch

1. Open one small pull request (the User-Agent change of step 1 is a good one) and check that CI runs and the sticky preview comment appears.
2. Check the minutes used after the first week under Settings, Billing.
3. Update `docs/status.md`: the factory is private, from which date.
