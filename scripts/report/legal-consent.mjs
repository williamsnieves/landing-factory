// The `legal-consent` item of the landing report (area legal): a site that declares Google Analytics 4 or the Meta Pixel
// (src/data/analytics.json, or processing.analyticsProviders of src/data/legal.json) must carry the consent banner of
// the analytics layer on every built page except 404.html, with a reject control and the "Cookie settings" control, no
// pre-checked category switch, and a privacy page that names each declared provider. The report reads markup; QA's
// `consent` group clicks through it. Supports compliance; it is not legal advice.
// Design: openspec/changes/add-analytics/design.md, section 6.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cap, makeItem } from './items.mjs';
import { findLegalPages, htmlText } from './legal.mjs';

/** How a privacy policy names each consent-based provider. */
const NAMES = {
  ga4: { label: 'Google Analytics', pattern: /google analytics/i },
  meta: { label: 'Meta', pattern: /\bmeta\b/i },
};

const readJson = (file) => {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

/**
 * The consent-based providers a site declares: from src/data/analytics.json (`ga4`, `metaPixel`) and from
 * processing.analyticsProviders of src/data/legal.json. Returns { providers: ['ga4'|'meta'], sources: string[] }.
 */
export function declaredConsentProviders(projectDir) {
  const found = new Set();
  const sources = [];
  const analytics = readJson(join(projectDir, 'src/data/analytics.json'));
  if (analytics) {
    if (String(analytics.ga4 ?? '').trim()) found.add('ga4');
    if (String(analytics.metaPixel ?? '').trim()) found.add('meta');
    if (found.size) sources.push('src/data/analytics.json');
  }
  const legal = readJson(join(projectDir, 'src/data/legal.json'));
  const listed = legal?.processing?.analyticsProviders;
  if (Array.isArray(listed)) {
    const consentBased = listed.filter((id) => id === 'ga4' || id === 'meta');
    for (const id of consentBased) found.add(id);
    if (consentBased.length) sources.push('src/data/legal.json');
  }
  return {
    providers: ['ga4', 'meta'].filter((id) => found.has(id)),
    sources,
  };
}

const hasAttr = (page, name) => page.scan.tags.some((tag) => name in tag.attrs);

/**
 * legal-consent.
 * @param {object} o
 * @param {object} o.model         loadDist() result
 * @param {string} o.projectDir    the site (or starter) folder holding src/data/
 * @param {string} o.siteCommand   the generator command named in fixes
 */
export function consentItem({ model, projectDir, siteCommand }) {
  const { providers, sources } = declaredConsentProviders(projectDir);
  if (!providers.length)
    return makeItem({
      id: 'legal-consent',
      area: 'legal',
      status: 'na',
      title:
        'Not applicable: the site declares no Google Analytics or Meta Pixel (no consent banner needed)',
    });

  const problems = [];
  const pages = model.pages.filter((page) => page.file !== '404.html');
  for (const page of pages) {
    if (!hasAttr(page, 'data-consent-banner')) {
      problems.push(
        `${page.path} has no consent banner (an element with data-consent-banner, rendered by <Analytics />)`,
      );
    } else if (!hasAttr(page, 'data-consent-reject'))
      problems.push(
        `${page.path} has a consent banner without a "Reject all" control (data-consent-reject)`,
      );
    if (!hasAttr(page, 'data-consent-open'))
      problems.push(
        `${page.path} has no "Cookie settings" control (data-consent-open, rendered by <CookieSettingsLink />) to change or withdraw the choice`,
      );
    for (const tag of page.scan.tags)
      if ('data-consent-category' in tag.attrs && 'checked' in tag.attrs)
        problems.push(
          `${page.path}:${tag.line} pre-checks the ${tag.attrs['data-consent-category'] || 'consent'} switch; every category must start unchecked`,
        );
  }

  const privacy = findLegalPages(model).privacy;
  if (!privacy.length)
    problems.push(
      'no privacy page in the build (/privacy/, /privacidad/ or data-legal-page="privacy") to name the analytics providers',
    );
  for (const page of privacy) {
    const text = htmlText(page.html);
    for (const id of providers)
      if (!NAMES[id].pattern.test(text))
        problems.push(
          `the privacy policy ${page.path} does not name ${NAMES[id].label}`,
        );
  }

  const declared = providers.map((id) => NAMES[id].label).join(' and ');
  if (problems.length)
    return makeItem({
      id: 'legal-consent',
      area: 'legal',
      status: 'fail',
      title: `${problems.length} consent banner problem(s) for ${declared}`,
      evidence: cap([`declared in ${sources.join(', ')}`, ...problems]),
      fix: `Place <Analytics config={analytics} /> once on every page and <CookieSettingsLink /> in every footer (src/components/analytics/, docs/analytics.md), keep every category switch unchecked, and render the privacy policy from the current legal data (\`${siteCommand}\`, then node scripts/analytics.mjs write --site <slug>). Not legal advice.`,
    });
  return makeItem({
    id: 'legal-consent',
    area: 'legal',
    status: 'warn',
    title: `Consent banner for ${declared} on ${pages.length} page(s), with reject and "Cookie settings" controls, switches unchecked, providers named in the privacy policy: verify the consent mechanism`,
    evidence: [
      `declared in ${sources.join(', ')}`,
      'the report reads the markup only; QA\'s consent group (pages[].consent) clicks "Reject all" and "Accept all"',
    ],
    fix: 'Verify the consent mechanism before going live: run QA (its consent group must pass), open a page in a private window, check that nothing from Google or Meta loads before a choice and that "Cookie settings" withdraws it. A lawyer should review the texts.',
  });
}
