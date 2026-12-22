// CSP origins per analytics provider (add-analytics, task 2.3): astro.config.mjs opens only what each enabled provider
// needs, merges connect-src with the forms layer, never adds 'unsafe-inline' to script-src, keeps the starter's policy
// unchanged, and its own origin table agrees with PROVIDERS in scripts/lib/analytics.mjs.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import config, {
  ANALYTICS_ORIGINS,
  analyticsOrigins,
  cspDirectives,
} from '../astro.config.mjs';
import { PROVIDERS, cspOrigins } from '../scripts/lib/analytics.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'analytics-csp-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const file = (value) => {
  const path = join(tmp, `data-${n++}.json`);
  writeFileSync(path, JSON.stringify(value));
  return path;
};
const MISSING = join(tmp, 'missing.json');
const data = (ids) =>
  file({
    version: 1,
    language: 'en',
    cloudflareToken: '',
    ga4: '',
    metaPixel: '',
    consentVersion: '',
    privacyPath: '/privacy/',
    ...ids,
  });

const TOKEN = '0123456789abcdef0123456789abcdef';

test('the origin table of astro.config.mjs agrees with PROVIDERS', () => {
  for (const provider of PROVIDERS)
    assert.deepEqual(
      ANALYTICS_ORIGINS[provider.field],
      provider.csp,
      provider.id,
    );
  assert.equal(Object.keys(ANALYTICS_ORIGINS).length, PROVIDERS.length);
});

test('each provider opens only its own origins', () => {
  assert.deepEqual(analyticsOrigins(MISSING), {
    script: [],
    connect: [],
    img: [],
  });
  const cases = [
    { cloudflareToken: TOKEN },
    { ga4: 'G-TEST12345' },
    { metaPixel: '000000000000001' },
    {
      cloudflareToken: TOKEN,
      ga4: 'G-TEST12345',
      metaPixel: '000000000000001',
    },
  ];
  for (const ids of cases)
    assert.deepEqual(analyticsOrigins(data(ids)), cspOrigins(ids));
  const ga = analyticsOrigins(data({ ga4: 'G-TEST12345' }));
  assert.deepEqual(ga.script, ['https://www.googletagmanager.com']);
  assert.ok(!JSON.stringify(ga).includes('facebook'));
  assert.ok(!JSON.stringify(ga).includes('cloudflareinsights'));
  // A broken file opens nothing.
  const broken = join(tmp, 'broken.json');
  writeFileSync(broken, '{');
  assert.deepEqual(analyticsOrigins(broken).script, []);
});

test('directives: one connect-src shared with Web3Forms, img-src keeps self and data:, nothing without analytics', () => {
  assert.deepEqual(
    cspDirectives({ legalFile: MISSING, analyticsFile: MISSING }),
    [],
  );
  const legal = file({
    processing: { forms: { providers: ['web3forms'] } },
  });
  const formsOnly = cspDirectives({ legalFile: legal, analyticsFile: MISSING });
  assert.deepEqual(formsOnly, [
    "form-action 'self' https://api.web3forms.com",
    "connect-src 'self' https://api.web3forms.com",
  ]);
  const both = cspDirectives({
    legalFile: legal,
    analyticsFile: data({ metaPixel: '000000000000001' }),
  });
  assert.deepEqual(both, [
    "form-action 'self' https://api.web3forms.com",
    "connect-src 'self' https://api.web3forms.com https://www.facebook.com",
    "img-src 'self' data: https://www.facebook.com",
  ]);
  assert.equal(both.filter((d) => d.startsWith('connect-src')).length, 1);
  const token = cspDirectives({
    legalFile: MISSING,
    analyticsFile: data({ cloudflareToken: TOKEN }),
  });
  assert.deepEqual(token, [
    "connect-src 'self' https://cloudflareinsights.com",
  ]);
});

test("the starter (no src/data/analytics.json) keeps its policy: no script origin, no 'unsafe-inline' in script-src", () => {
  const csp = config.security.csp;
  assert.equal(csp.scriptDirective, undefined);
  assert.deepEqual(csp.directives, ["base-uri 'self'", "object-src 'none'"]);
  const all = JSON.stringify(csp);
  assert.doesNotMatch(all, /googletagmanager|facebook|cloudflareinsights/);
});
