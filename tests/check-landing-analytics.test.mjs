// The `analytics` rule of scripts/check-landing.mjs (add-analytics, task 3.3) on temporary site folders: active only
// with an analytics ID in the brief; analytics.json current; the layer present and imported; the banner and "Cookie
// settings" on every built page but 404.html for GA4 or Meta, the beacon for a Cloudflare token; the privacy page
// naming the providers.
import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { analyticsContent } from '../scripts/analytics.mjs';
import {
  briefAnalyticsProviders,
  checkAnalytics,
} from '../scripts/check-landing.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const tmp = mkdtempSync(join(tmpdir(), 'check-landing-analytics-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const TOKEN = '0123456789abcdef0123456789abcdef';
const put = (base, path, text = '') => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
};
const fixtureBrief = () =>
  JSON.parse(
    readFileSync(join(ROOT, 'tests/fixtures/brief/brief.json'), 'utf8'),
  );

const BANNER =
  '<div data-analytics data-ga4="G-TEST12345" hidden></div><section data-consent-banner aria-label="Cookies" hidden><button data-consent-reject>Reject all</button></section><button data-consent-open hidden>Cookie settings</button>';
const BEACON = `<div data-analytics data-cf-token="${TOKEN}" hidden></div>`;
const page = (body) =>
  `<!doctype html><html lang="es"><head><title>t</title></head><body><main id="main">${body}</main></body></html>`;

/** A site folder with a brief, its analytics.json, the layer, a page importing it and a build. */
function setup({
  analytics = { ga4: 'G-TEST12345' },
  mode = 'cookies',
  data = true,
  layer = true,
  imported = true,
  markup = BANNER,
  privacy = 'Usamos Google Analytics solo con tu consentimiento.',
  dist = true,
} = {}) {
  const dir = join(mkdtempSync(join(tmp, 'root-')), 'sites', 'medida');
  const brief = fixtureBrief();
  if (analytics) brief.analytics = analytics;
  brief.legal.processing.analytics = analytics ? mode : 'none';
  put(dir, 'brief.json', JSON.stringify(brief, null, 2));
  if (data && analytics)
    put(dir, 'src/data/analytics.json', analyticsContent(brief));
  if (layer) {
    put(dir, 'src/components/analytics/Analytics.astro', '---\n---\n<div />\n');
    put(dir, 'src/components/analytics/client.ts', 'export {};\n');
  }
  put(dir, 'package.json', JSON.stringify({ name: 'site-medida' }));
  put(
    dir,
    'src/pages/index.astro',
    imported
      ? "---\nimport Analytics from '../components/analytics/Analytics.astro';\n---\n<Analytics />\n"
      : '---\n---\n<h1>Hola</h1>\n',
  );
  if (dist) {
    put(dir, 'dist/index.html', page(`<h1>Hola</h1>${markup}`));
    put(dir, 'dist/servicios/index.html', page(`<h1>Servicios</h1>${markup}`));
    put(dir, 'dist/404.html', page('<h1>No encontrada</h1>'));
    if (privacy !== null)
      put(
        dir,
        'dist/privacidad/index.html',
        page(`<h1>Privacidad</h1><p>${privacy}</p>${markup}`),
      );
  }
  return dir;
}
const messages = (failures) => failures.map((f) => f.message).join('\n');

test('the rule is inactive without an analytics ID in the brief', () => {
  const dir = setup({ analytics: null, markup: '' });
  assert.deepEqual(briefAnalyticsProviders(dir), []);
  assert.deepEqual(checkAnalytics(dir), []);
});

test('a site with current data, the layer, the banner on every page and a policy naming Google Analytics passes', () => {
  const dir = setup();
  assert.deepEqual(briefAnalyticsProviders(dir), ['ga4']);
  assert.deepEqual(checkAnalytics(dir), []);
});

test('a missing or stale analytics.json fails and names the command', () => {
  const missing = checkAnalytics(setup({ data: false }));
  assert.match(
    messages(missing),
    /analytics\.json does not exist; run: node scripts\/analytics\.mjs write --site medida/,
  );
  const dir = setup();
  writeFileSync(join(dir, 'src/data/analytics.json'), '{}\n');
  assert.match(messages(checkAnalytics(dir)), /out of date/);
  assert.ok(checkAnalytics(dir).every((f) => f.rule === 'analytics'));
});

test('a pruned or unused layer fails', () => {
  assert.match(
    messages(checkAnalytics(setup({ layer: false }))),
    /analytics layer is missing \(pruned\?\)/,
  );
  assert.match(
    messages(checkAnalytics(setup({ imported: false }))),
    /no page or layout imports <Analytics \/>/,
  );
});

test('a page without the banner or Cookie settings fails; 404.html is skipped', () => {
  const failures = checkAnalytics(setup({ markup: '' }));
  const text = messages(failures);
  assert.match(text, /\/index\.html has no consent banner/);
  assert.match(
    text,
    /\/servicios\/index\.html has no "Cookie settings" control/,
  );
  assert.doesNotMatch(text, /404\.html/);
});

test('a Cloudflare token needs the beacon configuration on every page but no banner', () => {
  const ok = setup({
    analytics: { cloudflareToken: TOKEN },
    mode: 'cookieless',
    markup: BEACON,
    privacy: 'Medimos las visitas con Cloudflare Web Analytics.',
  });
  assert.deepEqual(checkAnalytics(ok), []);
  const missing = setup({
    analytics: { cloudflareToken: TOKEN },
    mode: 'cookieless',
    markup: '',
    privacy: null,
  });
  assert.match(
    messages(checkAnalytics(missing)),
    /does not load the Cloudflare Web Analytics beacon/,
  );
});

test('the privacy page must exist for GA4 or Meta and name each provider', () => {
  assert.match(
    messages(checkAnalytics(setup({ privacy: null }))),
    /no privacy page in the build/,
  );
  const both = setup({
    analytics: { ga4: 'G-TEST12345', metaPixel: '000000000000001' },
    privacy: 'Usamos Google Analytics solo con tu consentimiento.',
  });
  const text = messages(checkAnalytics(both));
  assert.match(text, /does not name Meta/);
  assert.doesNotMatch(text, /does not name Google Analytics/);
});

test('without a build the rule fails and says to build first', () => {
  assert.match(messages(checkAnalytics(setup({ dist: false }))), /build first/);
});
