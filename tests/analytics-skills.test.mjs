// Our own skills cover analytics (add-analytics, task 4.1): /new-landing uses the analytics layer when the brief has an
// ID and prunes it otherwise; /brief-intake asks about statistics and ads without assuming.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

test('new-landing writes analytics.json, places the layer and its settings control, and prunes it otherwise', () => {
  const skill = read('.claude/skills/new-landing/SKILL.md');
  assert.match(skill, /node scripts\/analytics\.mjs write --site <slug>/);
  assert.match(skill, /<Analytics config=\{analytics\} \/>/);
  assert.match(skill, /<CookieSettingsLink \/>/);
  assert.match(skill, /with none, add nothing and keep the layer out/);
  assert.match(skill, /add <3d\|legal\|forms\|maps\|video\|analytics>/);
  assert.match(skill, /`legal-consent`/);
  assert.match(skill, /automatic Web Analytics injection off/);
  assert.match(skill, /never `'unsafe-inline'` in `script-src`/);
});

test('brief-intake asks about visit statistics and ads, never assumes an ID, and skips consent analytics on a prospect', () => {
  const skill = read('.claude/skills/brief-intake/SKILL.md');
  assert.match(
    skill,
    /"Do you want visit statistics\? Do you run Google or Meta ads\?"/,
  );
  assert.match(skill, /Never assume the answer, and never assume an ID/);
  assert.match(skill, /analytics\.cloudflareToken/);
  assert.match(skill, /analytics\.ga4/);
  assert.match(skill, /analytics\.metaPixel/);
  assert.match(skill, /an analytics ID cannot be assumed/);
  assert.match(skill, /never gets GA4 or a Meta Pixel/);
});
