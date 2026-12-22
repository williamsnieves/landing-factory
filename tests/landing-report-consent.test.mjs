// The `legal-consent` item of the landing report (add-analytics, task 3.1): not applicable without GA4 or Meta, a warning
// to verify the mechanism when every page carries the banner markup and the privacy page names the providers, and a
// failure for a missing banner, reject control or "Cookie settings" control, a pre-checked switch, or a privacy page
// that does not name a provider. Also `lf-consent` as essential storage. Run against the clean fixture site.
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

import {
  LEGAL_DEFAULTS,
  classifyName,
  classifyHost,
} from '../scripts/report/legal-rules.mjs';
import { declaredConsentProviders } from '../scripts/report/legal-consent.mjs';
import { itemOf, makeSite, runReport } from './report-fixture.mjs';

const sites = [];
after(() => sites.forEach((s) => s.cleanup()));

const ONLY = ['--only', 'static', '--skip', 'audit'];

const BANNER = ({ checked = '', reject = true } = {}) =>
  `<div data-analytics data-ga4="G-TEST12345" data-meta-pixel="000000000000001" data-consent-version="ga4+meta" hidden></div>
<section data-consent-banner aria-label="Cookie consent" hidden><h2>Cookies</h2>
<div data-consent-panel hidden><input type="checkbox" role="switch" data-consent-category="analytics" ${checked} aria-label="Analytics"></div>
${reject ? '<button type="button" data-consent-reject>Reject all</button>' : ''}
<button type="button" data-consent-accept>Accept all</button></section>`;
const LINK =
  '<button type="button" data-consent-open hidden>Cookie settings</button>';

const POLICY = (
  text = 'We use Google Analytics and the Meta Pixel only with your consent.',
  extra = BANNER() + LINK,
) =>
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Privacy policy</title>
<meta name="description" content="Privacy policy of the fixture landing, written for the report tests."></head>
<body><main id="main"><article data-legal-page="privacy"><h1>Privacy policy</h1><p>${text}</p></article></main>${extra}</body></html>`;

const ANALYTICS = (ids) =>
  JSON.stringify({
    version: 1,
    language: 'en',
    cloudflareToken: '',
    ga4: '',
    metaPixel: '',
    consentVersion: '',
    privacyPath: '/privacy/',
    ...ids,
  });

/** Every built HTML page of the fixture, relative to dist/. */
function pagesOf(s) {
  const out = [];
  const walk = (dir, prefix) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, `${prefix}${name}/`);
      else if (name.endsWith('.html')) out.push(`${prefix}${name}`);
    }
  };
  walk(s.distDir, '');
  return out;
}

/** A fixture site; `markup(page)` returns what to add before </body> of each built page (404.html included). */
function setup({
  analytics = { ga4: 'G-TEST12345', metaPixel: '000000000000001' },
  markup = () => BANNER() + LINK,
  policy = POLICY(),
} = {}) {
  const s = makeSite();
  sites.push(s);
  if (analytics) s.write('src/data/analytics.json', ANALYTICS(analytics));
  for (const page of pagesOf(s))
    s.write(
      `dist/${page}`,
      s.read(`dist/${page}`).replace('</body>', `${markup(page)}</body>`),
    );
  if (policy !== null) s.write('dist/privacy/index.html', policy);
  return s;
}
const consentOf = async (s) =>
  itemOf((await runReport(s, ONLY)).report, 'legal-consent');

test('no analytics data, or a Cloudflare token only: not applicable', async () => {
  const none = await consentOf(
    setup({ analytics: null, markup: () => '', policy: null }),
  );
  assert.equal(none.area, 'legal');
  assert.equal(none.status, 'na');
  const token = await consentOf(
    setup({
      analytics: { cloudflareToken: '0123456789abcdef0123456789abcdef' },
      markup: () => '',
      policy: null,
    }),
  );
  assert.equal(token.status, 'na');
});

test('banner, reject control and Cookie settings on every page and a policy naming both providers: warn to verify the mechanism', async () => {
  const item = await consentOf(setup());
  assert.equal(item.status, 'warn', JSON.stringify(item));
  assert.match(item.title, /verify the consent mechanism/);
  assert.match(item.title, /Google Analytics and Meta/);
  assert.ok(item.evidence.some((e) => /src\/data\/analytics\.json/.test(e)));
});

test('404.html needs no banner', async () => {
  const item = await consentOf(
    setup({ markup: (page) => (page === '404.html' ? '' : BANNER() + LINK) }),
  );
  assert.equal(item.status, 'warn', JSON.stringify(item));
});

test('a page without the banner or without Cookie settings fails and names the page', async () => {
  const item = await consentOf(
    setup({
      markup: (page) =>
        page === 'about/index.html'
          ? ''
          : page === 'index.html'
            ? BANNER()
            : BANNER() + LINK,
    }),
  );
  assert.equal(item.status, 'fail');
  assert.ok(
    item.evidence.some((e) => /^\/about\/ has no consent banner/.test(e)),
    item.evidence.join('\n'),
  );
  assert.ok(
    item.evidence.some((e) => /^\/ has no "Cookie settings" control/.test(e)),
    item.evidence.join('\n'),
  );
});

test('a banner without a reject control fails', async () => {
  const item = await consentOf(
    setup({ markup: () => BANNER({ reject: false }) + LINK }),
  );
  assert.equal(item.status, 'fail');
  assert.ok(
    item.evidence.some((e) => /without a "Reject all" control/.test(e)),
  );
});

test('a pre-checked category switch fails', async () => {
  const item = await consentOf(
    setup({ markup: () => BANNER({ checked: 'checked' }) + LINK }),
  );
  assert.equal(item.status, 'fail');
  assert.ok(
    item.evidence.some((e) => /pre-checks the analytics switch/.test(e)),
  );
});

test('no privacy page, or one that does not name Meta, fails', async () => {
  const missing = await consentOf(setup({ policy: null }));
  assert.equal(missing.status, 'fail');
  assert.ok(
    missing.evidence.some((e) => /no privacy page in the build/.test(e)),
  );
  const unnamed = await consentOf(
    setup({
      policy: POLICY('We use Google Analytics only with your consent.'),
    }),
  );
  assert.equal(unnamed.status, 'fail');
  assert.ok(unnamed.evidence.some((e) => /does not name Meta/.test(e)));
  assert.ok(
    !unnamed.evidence.some((e) => /does not name Google Analytics/.test(e)),
  );
});

test('legal.json analyticsProviders also declares the providers', async () => {
  const s = setup({ analytics: null, markup: () => '' });
  s.write(
    'src/data/legal.json',
    JSON.stringify({
      processing: { analyticsProviders: ['cloudflare', 'ga4'] },
    }),
  );
  assert.deepEqual(declaredConsentProviders(s.siteDir).providers, ['ga4']);
  const item = await consentOf(s);
  assert.equal(item.status, 'fail');
  assert.ok(item.evidence.some((e) => /src\/data\/legal\.json/.test(e)));
});

test('lf-consent is essential storage by default, _ga and _fbp are not, and the beacon host is cookieless', () => {
  assert.ok(LEGAL_DEFAULTS.essentialStorageKeys.includes('lf-consent'));
  assert.equal(
    classifyName('lf-consent', LEGAL_DEFAULTS.essentialStorageKeys),
    'essential',
  );
  assert.equal(
    classifyName('_ga_ABC', LEGAL_DEFAULTS.essentialCookies),
    'non-essential',
  );
  assert.equal(
    classifyName('_fbp', LEGAL_DEFAULTS.essentialCookies),
    'non-essential',
  );
  assert.equal(classifyHost('cloudflareinsights.com').category, 'cookieless');
  assert.equal(
    classifyHost('static.cloudflareinsights.com').category,
    'cookieless',
  );
});
