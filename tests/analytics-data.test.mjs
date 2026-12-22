// scripts/analytics.mjs (src/data/analytics.json from the brief) and the analytics records of scripts/legal.mjs
// (add-analytics, tasks 1.2 and 1.3).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { analyticsData, main } from '../scripts/analytics.mjs';
import { legalData, renderLegalJson } from '../scripts/legal.mjs';
import {
  consentVersion,
  cspOrigins,
  isConsentCookie,
  providerOfHost,
} from '../scripts/lib/analytics.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const FIXTURE = join(ROOT, 'tests/fixtures/brief');
const tmp = mkdtempSync(join(tmpdir(), 'analytics-data-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const TOKEN = '0123456789abcdef0123456789abcdef';
const GA4 = 'G-TEST12345';
const PIXEL = '000000000000001';

const fixture = () =>
  JSON.parse(readFileSync(join(FIXTURE, 'brief.json'), 'utf8'));
const withAnalytics = (analytics, mode = 'cookies', edit = () => {}) => {
  const brief = fixture();
  brief.analytics = analytics;
  brief.legal.processing.analytics = mode;
  edit(brief);
  return brief;
};

function factory(brief, slug = 'tienda') {
  const root = mkdtempSync(join(tmp, 'root-'));
  const siteDir = join(root, 'sites', slug);
  mkdirSync(siteDir, { recursive: true });
  cpSync(join(FIXTURE, 'assets'), join(siteDir, 'assets'), { recursive: true });
  const setBrief = (b) =>
    writeFileSync(join(siteDir, 'brief.json'), JSON.stringify(b, null, 2));
  setBrief(brief);
  const file = join(siteDir, 'src/data/analytics.json');
  return {
    root,
    siteDir,
    slug,
    setBrief,
    file,
    read: () => JSON.parse(readFileSync(file, 'utf8')),
  };
}

function cli(f, args) {
  const out = [];
  const err = [];
  const code = main(
    [...args, '--site', f.slug],
    { log: (m) => out.push(m), error: (m) => err.push(m) },
    f.root,
  );
  return { code, out: out.join('\n'), err: err.join('\n') };
}

test('write builds analytics.json from the brief; check passes, then fails after the brief changes', () => {
  const f = factory(withAnalytics({ ga4: GA4 }));
  assert.equal(cli(f, ['check']).code, 1, 'no file yet: stale');
  const written = cli(f, ['write']);
  assert.equal(written.code, 0, written.err);
  assert.match(written.out, /wrote sites\/tienda\/src\/data\/analytics.json/);
  assert.match(written.out, /consent banner for ga4/);
  assert.deepEqual(f.read(), {
    version: 1,
    language: 'es',
    cloudflareToken: '',
    ga4: GA4,
    metaPixel: '',
    consentVersion: 'ga4',
    privacyPath: '/privacidad/',
  });
  assert.equal(cli(f, ['check']).code, 0);

  f.setBrief(withAnalytics({ ga4: GA4, metaPixel: PIXEL }));
  const stale = cli(f, ['check']);
  assert.equal(stale.code, 1);
  assert.match(stale.err, /out of date/);
  assert.equal(cli(f, ['write']).code, 0);
  assert.equal(f.read().consentVersion, 'ga4+meta');
});

test('a token-only brief has no consent version; a brief without IDs writes nothing and a leftover file is stale', () => {
  const f = factory(withAnalytics({ cloudflareToken: TOKEN }, 'cookieless'));
  const written = cli(f, ['write']);
  assert.equal(written.code, 0);
  assert.match(written.out, /no consent banner \(cookieless\)/);
  assert.equal(f.read().consentVersion, '');
  assert.equal(f.read().cloudflareToken, TOKEN);

  f.setBrief(fixture());
  const leftover = cli(f, ['check']);
  assert.equal(leftover.code, 1);
  assert.match(leftover.err, /names no analytics ID/);

  const g = factory(fixture());
  const none = cli(g, ['write']);
  assert.equal(none.code, 0);
  assert.match(none.out, /nothing to write/);
  assert.equal(existsSync(g.file), false);
});

test('usage errors exit 2 and an invalid brief exits 1', () => {
  const f = factory(withAnalytics({ ga4: GA4 }, 'cookieless'));
  assert.equal(cli(f, []).code, 2);
  assert.equal(cli(f, ['publish']).code, 2);
  const invalid = cli(f, ['write']);
  assert.equal(invalid.code, 1);
  assert.match(invalid.err, /legal\.processing\.analytics/);
  const out = [];
  assert.equal(
    main(['write'], { log: () => {}, error: (m) => out.push(m) }, f.root),
    2,
  );
});

test('a multi-locale brief records the privacy path of each locale', () => {
  const data = analyticsData(
    withAnalytics({ metaPixel: PIXEL }, 'cookies', (b) => {
      b.languages = ['es', 'en'];
    }),
  );
  assert.equal(data.privacyPath, '/privacidad/');
  assert.equal(data.defaultLocale, 'es');
  assert.deepEqual(data.locales, [
    { locale: 'es', privacyPath: '/privacidad/' },
    { locale: 'en', privacyPath: '/en/privacy/' },
  ]);
  const english = analyticsData(
    withAnalytics({ ga4: GA4 }, 'cookies', (b) => {
      b.language = 'en';
    }),
  );
  assert.equal(english.privacyPath, '/privacy/');
  assert.equal(english.language, 'en');
});

test('the written file is stable under Prettier', () => {
  const f = factory(
    withAnalytics(
      { cloudflareToken: TOKEN, ga4: GA4, metaPixel: PIXEL },
      'cookies',
      (b) => {
        b.languages = ['es', 'en'];
      },
    ),
  );
  assert.equal(cli(f, ['write']).code, 0);
  const result = spawnSync(
    process.execPath,
    [join(ROOT, 'node_modules/prettier/bin/prettier.cjs'), '--check', f.file],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('provider helpers: CSP origins per provider, consent version, hosts and cookie names', () => {
  assert.deepEqual(cspOrigins({}), { script: [], connect: [], img: [] });
  assert.deepEqual(cspOrigins({ cloudflareToken: TOKEN }), {
    script: ['https://static.cloudflareinsights.com'],
    connect: ['https://cloudflareinsights.com'],
    img: [],
  });
  const ga = cspOrigins({ ga4: GA4 });
  assert.deepEqual(ga.script, ['https://www.googletagmanager.com']);
  assert.ok(ga.connect.includes('https://*.google-analytics.com'));
  assert.ok(!ga.script.some((o) => /facebook|cloudflare/.test(o)));
  const meta = cspOrigins({ metaPixel: PIXEL });
  assert.deepEqual(meta, {
    script: ['https://connect.facebook.net'],
    connect: ['https://www.facebook.com'],
    img: ['https://www.facebook.com'],
  });
  assert.equal(consentVersion(['cloudflare']), '');
  assert.equal(consentVersion(['meta', 'ga4']), 'ga4+meta');
  assert.equal(providerOfHost('region1.google-analytics.com').id, 'ga4');
  assert.equal(providerOfHost('www.facebook.com').id, 'meta');
  assert.equal(
    providerOfHost('static.cloudflareinsights.com').id,
    'cloudflare',
  );
  assert.equal(providerOfHost('example.com'), null);
  assert.equal(providerOfHost('notfacebook.com'), null);
  for (const name of ['_ga', '_ga_ABC123', '_gid', '_fbp'])
    assert.ok(isConsentCookie(name), name);
  for (const name of ['lf-consent', '_gallery', '__cf_bm'])
    assert.ok(!isConsentCookie(name), name);
});

test('legal.json lists the analytics providers and requires the privacy page for GA4 or Meta, even for a US-only market', () => {
  const { data } = legalData(
    withAnalytics({ ga4: GA4, metaPixel: PIXEL }, 'cookies', (b) => {
      b.legal.markets = ['US'];
    }),
  );
  assert.deepEqual(data.pages, ['privacy']);
  assert.deepEqual(data.processing.analyticsProviders, ['ga4', 'meta']);

  const token = legalData(
    withAnalytics({ cloudflareToken: TOKEN }, 'cookieless', (b) => {
      b.legal.markets = ['US'];
    }),
  ).data;
  assert.deepEqual(token.pages, [], 'a cookieless token alone needs no page');
  assert.deepEqual(token.processing.analyticsProviders, ['cloudflare']);
});

test('a brief without analytics gives exactly the legal.json it gave before (no new key)', () => {
  const { data } = legalData(fixture());
  assert.equal('analyticsProviders' in data.processing, false);
  assert.deepEqual(Object.keys(data.processing), [
    'analytics',
    'forms',
    'embeds',
  ]);
  assert.doesNotMatch(renderLegalJson(data), /analyticsProviders/);
});

test('the privacy texts name every provider, its company, cookies, retention, transfer and the settings control', async () => {
  // texts.ts is TypeScript; read it as text and check the wording the report and check-landing look for.
  const source = readFileSync(
    join(ROOT, 'src/components/legal/texts.ts'),
    'utf8',
  );
  for (const words of [
    'Cloudflare, Inc.',
    'Google Ireland Limited',
    'Meta Platforms Ireland Limited',
    '_ga_<id>',
    '_fbp',
    '2 years',
    '2 años',
    '90 days',
    '90 días',
    'EU-US Data Privacy Framework',
    'Marco de Privacidad de Datos UE-EE. UU.',
    '"Cookie settings"',
    '"Configuración de cookies"',
    'Google Analytics',
    'Meta Pixel',
    'Píxel de Meta',
  ])
    assert.ok(source.includes(words), `texts.ts should say ${words}`);
  const component = readFileSync(
    join(ROOT, 'src/components/legal/PrivacyPolicy.astro'),
    'utf8',
  );
  assert.match(component, /data-legal-measurement/);
  assert.match(component, /not legal advice/);
});
