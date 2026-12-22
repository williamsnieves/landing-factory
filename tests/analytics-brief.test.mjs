// Brief `analytics` section (add-analytics, task 1.1).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  emptyBrief,
  missingFields,
  summarizeBrief,
  validateBrief,
} from '../scripts/lib/brief-schema.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const FIXTURE = join(ROOT, 'tests/fixtures/brief');
const options = { baseDir: FIXTURE, patternsDir: join(ROOT, 'patterns') };

// Fake IDs in the right shape: never a real account.
const TOKEN = '0123456789abcdef0123456789abcdef';
const GA4 = 'G-TEST12345';
const PIXEL = '000000000000001';

const base = () =>
  JSON.parse(readFileSync(join(FIXTURE, 'brief.json'), 'utf8'));
const withAnalytics = (analytics, mode) => {
  const brief = base();
  brief.analytics = analytics;
  if (mode !== undefined) brief.legal.processing.analytics = mode;
  return brief;
};
const errorsOf = (brief) => validateBrief(brief, options);
const paths = (errors) => errors.map((e) => e.path);
const analyticsQuestions = (brief) =>
  missingFields(brief)
    .map((f) => f.path)
    .filter((p) => p.startsWith('analytics'));

test('older briefs and the init skeleton stay valid and carry no analytics section', () => {
  assert.deepEqual(errorsOf(base()), []);
  const skeleton = emptyBrief({ language: 'es', niche: 'x' });
  assert.equal('analytics' in skeleton, false);
  assert.ok(
    validateBrief(skeleton).every((e) => !e.path.startsWith('analytics')),
  );
});

test('valid IDs pass with the matching processing answer, and the summary shows them', () => {
  const brief = withAnalytics(
    { cloudflareToken: TOKEN, ga4: GA4, metaPixel: PIXEL },
    'cookies',
  );
  assert.deepEqual(errorsOf(brief), []);
  const summary = summarizeBrief(brief);
  assert.match(summary, new RegExp(`Cloudflare Web Analytics token: ${TOKEN}`));
  assert.match(summary, /GA4 measurement ID: G-TEST12345/);
  assert.match(summary, /Meta Pixel ID: 000000000000001/);
  assert.deepEqual(
    errorsOf(withAnalytics({ cloudflareToken: TOKEN }, 'cookieless')),
    [],
  );
});

test('malformed IDs and unknown keys fail, each naming its field', () => {
  const brief = withAnalytics(
    {
      cloudflareToken: 'not-a-token',
      ga4: 'UA-12345-1',
      metaPixel: '1234',
      gtm: 'GTM-XXXX',
    },
    'cookies',
  );
  const errors = errorsOf(brief);
  for (const path of [
    'analytics.cloudflareToken',
    'analytics.ga4',
    'analytics.metaPixel',
    'analytics.gtm',
  ])
    assert.ok(paths(errors).includes(path), `expected an error on ${path}`);
  assert.match(
    errors.find((e) => e.path === 'analytics.ga4').message,
    /GA4 measurement ID/,
  );
  // Lowercase GA4 and a 17-digit pixel are refused too.
  const more = errorsOf(
    withAnalytics(
      { ga4: 'g-abc1234', metaPixel: '12345678901234567' },
      'cookies',
    ),
  );
  assert.ok(paths(more).includes('analytics.ga4'));
  assert.ok(paths(more).includes('analytics.metaPixel'));
});

test('the processing answer must agree with the IDs and the message names the expected value', () => {
  const cookieless = errorsOf(withAnalytics({ ga4: GA4 }, 'cookieless'));
  const mismatch = cookieless.find(
    (e) => e.path === 'legal.processing.analytics',
  );
  assert.ok(mismatch);
  assert.match(mismatch.message, /must be "cookies"/);
  assert.match(mismatch.message, /ga4/);

  const cookies = errorsOf(
    withAnalytics({ cloudflareToken: TOKEN }, 'cookies'),
  );
  assert.match(
    cookies.find((e) => e.path === 'legal.processing.analytics').message,
    /must be "cookieless"/,
  );
  const none = errorsOf(withAnalytics({ metaPixel: PIXEL }, 'none'));
  assert.ok(paths(none).includes('legal.processing.analytics'));
});

test('GA4 or Meta require a legal market; the Cloudflare token does not', () => {
  const brief = withAnalytics({ ga4: GA4 }, 'cookies');
  brief.legal.markets = [];
  const errors = errorsOf(brief);
  assert.match(
    errors.find((e) => e.path === 'analytics').message,
    /requires a legal market/,
  );
  const token = withAnalytics({ cloudflareToken: TOKEN }, 'cookieless');
  token.legal.markets = [];
  assert.deepEqual(errorsOf(token), []);
});

test('no analytics ID, nor the section, can be listed in assumed', () => {
  for (const field of [
    'analytics',
    'analytics.cloudflareToken',
    'analytics.ga4',
    'analytics.metaPixel',
  ]) {
    const brief = withAnalytics(
      { cloudflareToken: TOKEN, ga4: GA4, metaPixel: PIXEL },
      'cookies',
    );
    brief.assumed = [{ field, reason: 'guessed' }];
    const error = errorsOf(brief).find((e) => e.path === 'assumed[0].field');
    assert.ok(error, `expected ${field} to be refused in assumed`);
    assert.match(error.message, /cannot be assumed/);
  }
});

test('a prospect brief refuses GA4 and Meta but accepts a Cloudflare token', () => {
  const brief = emptyBrief({ language: 'es', niche: 'x' });
  brief.business.name = 'Fisio';
  brief.goal.primary.label = 'Pide cita';
  brief.prospect = {
    status: 'prospect',
    sources: [
      {
        field: 'business.name',
        url: 'https://example.com',
        retrieved: '2026-12-01',
      },
    ],
  };
  brief.legal.markets = ['ES'];
  brief.legal.processing.analytics = 'cookies';
  brief.analytics = { ga4: GA4, metaPixel: PIXEL };
  const errors = validateBrief(brief);
  for (const path of ['analytics.ga4', 'analytics.metaPixel'])
    assert.match(
      errors.find((e) => e.path === path)?.message ?? '',
      /a prospect cannot consent/,
    );
  brief.analytics = { cloudflareToken: TOKEN };
  brief.legal.processing.analytics = 'cookieless';
  assert.deepEqual(validateBrief(brief), []);
});

test('brief missing asks for the IDs only when the processing answer calls for them', () => {
  const none = base();
  assert.deepEqual(analyticsQuestions(none), []);

  const cookieless = base();
  cookieless.legal.processing.analytics = 'cookieless';
  assert.deepEqual(analyticsQuestions(cookieless), [
    'analytics.cloudflareToken',
  ]);
  cookieless.analytics = { cloudflareToken: TOKEN };
  assert.deepEqual(analyticsQuestions(cookieless), []);

  const cookies = base();
  cookies.legal.processing.analytics = 'cookies';
  assert.deepEqual(analyticsQuestions(cookies), [
    'analytics.ga4',
    'analytics.metaPixel',
  ]);
  cookies.analytics = { ga4: GA4 };
  assert.deepEqual(
    analyticsQuestions(cookies),
    [],
    'one consent-based ID answers the question; Meta is optional',
  );
  const hint = missingFields(base()).length; // no crash on a brief without the section
  assert.ok(hint >= 0);
});
