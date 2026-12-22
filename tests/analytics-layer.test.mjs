// The analytics layer (add-analytics, tasks 2.1 and 2.2): the starter's /analytics/ demo in Chromium (banner, reject,
// accept, settings, withdrawal, versions, keyboard, no JavaScript, 375 px, CSP), the component sources, and the layer's
// prune, add and check on fixture sites in a temporary factory root. Every request to Google, Meta and Cloudflare is
// answered locally (scripts/qa/consent-checks.mjs): the tests never contact them. Real sites are never touched.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import { analyticsTexts } from '../src/components/analytics/texts.ts';
import { COPIED_PATHS } from '../scripts/new-site.mjs';
import {
  isConsentHost,
  withAnalyticsInterception,
} from '../scripts/qa/consent-checks.mjs';
import { startStatic } from '../scripts/qa/server.mjs';
import { buildStarter } from './starter-build.mjs';
import { LAYERS } from '../scripts/site-layers.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const LAYERS_SCRIPT = join(ROOT, 'scripts/site-layers.mjs');
const envChrome = process.env.QA_CHROME_PATH || process.env.CHROME_PATH;
const chromePath = envChrome || chromium.executablePath();
const skip = existsSync(chromePath) ? false : 'no Chromium installed';

const tmp = mkdtempSync(join(tmpdir(), 'analytics-layer-'));
const outDir = join(tmp, 'dist');
let server;
let browser;

before(async () => {
  const built = await buildStarter(ROOT, outDir);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  if (skip) return;
  server = await startStatic(outDir);
  browser = withAnalyticsInterception(
    await chromium.launch(envChrome ? { executablePath: envChrome } : {}),
  );
});
after(async () => {
  await browser?.close();
  await server?.close();
  rmSync(tmp, { recursive: true, force: true });
});

const DEMO = '/analytics/';

/** A fresh context and page on the demo, recording every request URL and CSP violation. */
async function open({
  width = 1440,
  javaScriptEnabled = true,
  path = DEMO,
} = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    javaScriptEnabled,
  });
  const page = await context.newPage();
  const urls = [];
  page.on('request', (request) => urls.push(request.url()));
  await page.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__violations.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await page.goto(`${server.baseUrl}${path}`, { waitUntil: 'load' });
  const consentHosts = () =>
    [...new Set(urls.map((u) => new URL(u).hostname))]
      .filter(isConsentHost)
      .sort();
  return { context, page, urls, consentHosts };
}

const choice = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('lf-consent') ?? 'null'));

test('the built pages have no third-party <script src>; the starter home page keeps its CSP', () => {
  for (const file of ['analytics/index.html', 'analytics/privacy/index.html']) {
    const html = readFileSync(join(outDir, file), 'utf8');
    for (const tag of html.match(/<script\b[^>]*\bsrc=["'][^"']+["']/gi) ?? [])
      assert.doesNotMatch(tag, /src=["']https?:/, `${file}: ${tag}`);
    assert.match(html, /\sdata-consent-banner\b/);
    assert.match(html, /\sdata-consent-open\b/);
    assert.doesNotMatch(html, /data-consent-category="[^"]+"[^>]*\schecked\b/);
  }
  const home = readFileSync(join(outDir, 'index.html'), 'utf8');
  const policy = /content-security-policy" content="([^"]+)"/.exec(home)[1];
  assert.doesNotMatch(
    policy,
    /googletagmanager|facebook|cloudflareinsights|connect-src|img-src/,
  );
  const demo = readFileSync(join(outDir, 'analytics/index.html'), 'utf8');
  const demoPolicy = /content-security-policy" content="([^"]+)"/.exec(demo)[1];
  assert.match(
    demoPolicy,
    /script-src 'self' https:\/\/www\.googletagmanager\.com https:\/\/connect\.facebook\.net/,
  );
  assert.doesNotMatch(demoPolicy, /script-src[^;]*'unsafe-inline'/);
});

test(
  'first visit: the banner shows, nothing from Google or Meta is requested, no cookie is set',
  { skip },
  async () => {
    const { context, page, consentHosts } = await open();
    await page.locator('[data-consent-banner]').waitFor({ state: 'visible' });
    assert.equal(await page.isVisible('[data-consent-open]'), true);
    // Equal weight: Accept all and Reject all share their classes.
    const classes = await page.evaluate(() => [
      document.querySelector('[data-consent-accept]').className,
      document.querySelector('[data-consent-reject]').className,
    ]);
    assert.equal(classes[0], classes[1]);
    // The first visit does not steal focus.
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.closest('[data-consent-banner]')
          ? 'banner'
          : 'page',
      ),
      'page',
    );
    await page.waitForTimeout(500);
    assert.deepEqual(consentHosts(), []);
    assert.deepEqual(await context.cookies(), []);
    assert.equal(await choice(page), null);
    await context.close();
  },
);

test(
  '"Reject all" stores the choice, hides the banner and loads nothing, also on the next page',
  { skip },
  async () => {
    const { context, page, consentHosts } = await open();
    await page.click('[data-consent-reject]');
    assert.equal(await page.isVisible('[data-consent-banner]'), false);
    const stored = await choice(page);
    assert.equal(stored.version, 'ga4+meta');
    assert.deepEqual(stored.categories, {
      analytics: false,
      advertising: false,
    });
    assert.match(stored.date, /^\d{4}-\d{2}-\d{2}T/);
    await page.goto(`${server.baseUrl}/analytics/privacy/`, {
      waitUntil: 'load',
    });
    await page.waitForTimeout(500);
    assert.equal(await page.isVisible('[data-consent-banner]'), false);
    assert.deepEqual(consentHosts(), []);
    assert.deepEqual(await page.evaluate(() => window.__violations), []);
    await context.close();
  },
);

test(
  '"Accept all" requests GA4 and the Meta Pixel (answered locally) and grants Consent Mode v2 under the CSP',
  { skip },
  async () => {
    const { context, page, urls, consentHosts } = await open();
    const ga = page.waitForRequest((r) =>
      r.url().includes('/gtag/js?id=G-DEMO000000'),
    );
    const fb = page.waitForRequest((r) =>
      r.url().endsWith('/en_US/fbevents.js'),
    );
    await page.click('[data-consent-accept]');
    await Promise.all([ga, fb]);
    assert.deepEqual(consentHosts(), [
      'connect.facebook.net',
      'www.googletagmanager.com',
    ]);
    assert.ok(
      !urls.some((u) => /cloudflareinsights/.test(u)),
      'no token: no beacon',
    );
    const layer = await page.evaluate(() =>
      window.dataLayer.map((args) => Array.from(args)),
    );
    assert.deepEqual(layer[0].slice(0, 2), ['consent', 'default']);
    assert.equal(layer[0][2].analytics_storage, 'denied');
    assert.deepEqual(layer[1].slice(0, 2), ['consent', 'update']);
    assert.deepEqual(layer[1][2], {
      analytics_storage: 'granted',
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
    });
    assert.deepEqual(
      layer.find((a) => a[0] === 'config'),
      ['config', 'G-DEMO000000'],
    );
    const queue = await page.evaluate(() => window.fbq.queue);
    assert.deepEqual(queue[0], ['init', '000000000000000']);
    assert.deepEqual(queue[1], ['track', 'PageView']);
    assert.deepEqual(await page.evaluate(() => window.__violations), []);
    await context.close();
  },
);

test(
  'Settings shows unchecked switches; saving analytics only loads Google and keeps the ad signals denied',
  { skip },
  async () => {
    const { context, page, consentHosts } = await open();
    await page.click('[data-consent-settings]');
    assert.equal(
      await page.getAttribute('[data-consent-settings]', 'aria-expanded'),
      'true',
    );
    const switches = page.locator('[data-consent-category]');
    assert.equal(await switches.count(), 2);
    for (const value of await switches.evaluateAll((els) =>
      els.map((e) => e.checked),
    ))
      assert.equal(value, false);
    await page.check('[data-consent-category="analytics"]');
    const ga = page.waitForRequest((r) => r.url().includes('/gtag/js'));
    await page.click('[data-consent-save]');
    await ga;
    await page.waitForTimeout(300);
    assert.deepEqual(consentHosts(), ['www.googletagmanager.com']);
    assert.deepEqual((await choice(page)).categories, {
      analytics: true,
      advertising: false,
    });
    const update = await page.evaluate(() => Array.from(window.dataLayer[1]));
    assert.equal(update[2].analytics_storage, 'granted');
    assert.equal(update[2].ad_storage, 'denied');
    await context.close();
  },
);

test(
  'withdrawing from "Cookie settings" deletes _ga* and _fbp, focuses the banner and returns focus; the next load requests nothing',
  { skip },
  async () => {
    const { context, page, urls } = await open();
    await page.click('[data-consent-accept]');
    await page.waitForTimeout(300);
    // What GA4 and the pixel would have set (the local answers set nothing).
    await page.evaluate(() => {
      document.cookie = '_ga=GA1.1.1.1; path=/';
      document.cookie = '_ga_DEMO000000=GS1.1; path=/';
      document.cookie = '_fbp=fb.1.1.1; path=/';
      document.cookie = 'unrelated=1; path=/';
    });
    await page.click('[data-consent-open]');
    assert.equal(await page.isVisible('[data-consent-banner]'), true);
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.hasAttribute('data-consent-title'),
      ),
      true,
    );
    // The stored choice is shown in the switches.
    await page.click('[data-consent-settings]');
    assert.equal(
      await page.isChecked('[data-consent-category="analytics"]'),
      true,
    );
    await page.click('[data-consent-reject]');
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.hasAttribute('data-consent-open'),
      ),
      true,
    );
    const names = (await context.cookies()).map((c) => c.name).sort();
    assert.deepEqual(names, ['unrelated']);
    assert.deepEqual((await choice(page)).categories, {
      analytics: false,
      advertising: false,
    });
    const last = await page.evaluate(() => Array.from(window.dataLayer.at(-1)));
    assert.deepEqual(last.slice(0, 2), ['consent', 'update']);
    assert.equal(last[2].analytics_storage, 'denied');
    urls.length = 0;
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(500);
    assert.ok(!urls.some((u) => isConsentHost(new URL(u).hostname)));
    await context.close();
  },
);

test(
  'a stored choice of another version asks again; Escape closes a reopened banner but not the first one',
  { skip },
  async () => {
    const { context, page } = await open();
    await page.evaluate(() =>
      localStorage.setItem(
        'lf-consent',
        JSON.stringify({
          version: 'ga4',
          date: '2026-01-01T00:00:00.000Z',
          categories: { analytics: true, advertising: false },
        }),
      ),
    );
    await page.reload({ waitUntil: 'load' });
    await page.locator('[data-consent-banner]').waitFor({ state: 'visible' });
    await page.focus('[data-consent-reject]');
    await page.keyboard.press('Escape');
    assert.equal(
      await page.isVisible('[data-consent-banner]'),
      true,
      'no choice yet: Escape does not dismiss',
    );
    await page.keyboard.press('Enter'); // Reject all, from the keyboard
    assert.equal(await page.isVisible('[data-consent-banner]'), false);
    await page.click('[data-consent-open]');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('[data-consent-banner]'), false);
    await context.close();
  },
);

test(
  'without JavaScript nothing loads and neither the banner nor the settings control shows',
  { skip },
  async () => {
    const { context, page, urls } = await open({ javaScriptEnabled: false });
    assert.equal(await page.isVisible('[data-consent-banner]'), false);
    assert.equal(await page.isVisible('[data-consent-open]'), false);
    assert.ok(!urls.some((u) => isConsentHost(new URL(u).hostname)));
    await context.close();
  },
);

test(
  'at 375 px the banner fits, the page does not scroll sideways and stays usable behind it',
  { skip },
  async () => {
    const { context, page } = await open({ width: 375 });
    await page.locator('[data-consent-banner]').waitFor({ state: 'visible' });
    await page.click('[data-consent-settings]');
    const m = await page.evaluate(() => {
      const banner = document
        .querySelector('[data-consent-banner]')
        .getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        left: banner.left,
        right: banner.right,
        height: banner.height,
        vh: window.innerHeight,
      };
    });
    assert.ok(m.scrollWidth <= 375, `scrollWidth ${m.scrollWidth}`);
    assert.ok(m.left >= 0 && m.right <= 375);
    assert.ok(m.height <= m.vh * 0.7 + 1, 'at most 70% of the viewport');
    // No cookie wall: the page's own content can still be scrolled to and read.
    await page.mouse.wheel(0, 400);
    assert.equal(await page.isVisible('h1'), true);
    await context.close();
  },
);

test('reduced motion: the banner has no animation', { skip }, async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${server.baseUrl}${DEMO}`, { waitUntil: 'load' });
  await page.locator('[data-consent-banner]').waitFor({ state: 'visible' });
  assert.equal(
    await page.evaluate(
      () =>
        getComputedStyle(document.querySelector('[data-consent-banner]'))
          .animationName,
    ),
    'none',
  );
  await context.close();
});

// --- component sources and texts ---------------------------------------------------------

test('texts in English and Spanish, English for other locales', () => {
  assert.equal(analyticsTexts('en').accept, 'Accept all');
  assert.equal(analyticsTexts('en').reject, 'Reject all');
  assert.equal(analyticsTexts('es').reject, 'Rechazar todas');
  assert.equal(
    analyticsTexts('es-MX').cookieSettings,
    'Configuración de cookies',
  );
  assert.equal(analyticsTexts('fr').cookieSettings, 'Cookie settings');
  assert.match(
    analyticsTexts('en').intro({ ga4: true, meta: false }),
    /Google Analytics/,
  );
  assert.doesNotMatch(
    analyticsTexts('en').intro({ ga4: true, meta: false }),
    /Meta/,
  );
  assert.match(
    analyticsTexts('es').intro({ ga4: false, meta: true }),
    /Píxel de Meta/,
  );
});

test('the layer never uses is:inline or set:html, and client.ts spells out no provider host (the URLs are gated placeholders)', () => {
  const dir = join(ROOT, 'src/components/analytics');
  for (const name of readdirSync(dir)) {
    const source = readFileSync(join(dir, name), 'utf8');
    assert.doesNotMatch(source, /is:inline|set:html|innerHTML/, name);
    if (name !== 'scripts.ts')
      assert.doesNotMatch(
        source,
        /googletagmanager|facebook\.net|cloudflareinsights/,
        name,
      );
  }
  const html = readFileSync(join(outDir, 'analytics/index.html'), 'utf8');
  assert.match(
    html,
    /data-consent="analytics"[^>]*data-consent-src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-DEMO000000"/,
  );
  assert.match(
    html,
    /data-consent="advertising"[^>]*data-consent-src="https:\/\/connect\.facebook\.net\/en_US\/fbevents\.js"/,
  );
});

// --- the optional layer --------------------------------------------------------------------

const put = (base, path, text = '') => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
};

function layerFactory() {
  const root = mkdtempSync(join(tmp, 'root-'));
  put(
    root,
    'package.json',
    JSON.stringify({ name: 'fixture', dependencies: {}, devDependencies: {} }),
  );
  put(root, 'src/components/analytics/Analytics.astro', '---\n---\n<div />\n');
  put(root, 'src/components/analytics/client.ts', 'export {};\n');
  return root;
}

function layerSite(root, slug, files = {}) {
  const dir = join(root, 'sites', slug);
  put(dir, 'package.json', JSON.stringify({ name: `site-${slug}` }));
  put(dir, 'src/components/analytics/Analytics.astro', '---\n---\n<div />\n');
  put(dir, 'src/components/analytics/client.ts', 'export {};\n');
  put(dir, 'src/pages/index.astro', '---\n---\n<h1>Home</h1>\n');
  for (const [path, text] of Object.entries(files)) put(dir, path, text);
  return dir;
}

function layers(root, ...args) {
  const result = spawnSync(process.execPath, [LAYERS_SCRIPT, ...args], {
    encoding: 'utf8',
    env: { ...process.env, LANDING_FACTORY_ROOT: root },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

test('new-site copies the analytics components and the layer is registered', () => {
  assert.ok(COPIED_PATHS.includes('src/components/analytics'));
  assert.deepEqual(LAYERS.analytics.paths, ['src/components/analytics']);
  assert.equal(LAYERS.analytics.requires, undefined);
  const knip = JSON.parse(readFileSync(join(ROOT, 'knip.json'), 'utf8'));
  assert.ok(
    knip.workspaces['.'].entry.includes('src/components/analytics/client.ts'),
  );
  assert.ok(
    knip.workspaces['sites/*'].entry.includes(
      'src/components/analytics/client.ts',
    ),
  );
});

test('check fails for an unused analytics layer until prune removes it; a used one stays', () => {
  const root = layerFactory();
  const dir = layerSite(root, 'plain');
  const before = layers(root, 'check', '--site', 'plain');
  assert.equal(before.code, 1);
  assert.match(
    before.err,
    /plain: holds the analytics components \(analytics\)/,
  );
  assert.equal(layers(root, 'prune', '--site', 'plain').code, 0);
  assert.ok(!existsSync(join(dir, 'src/components/analytics')));
  assert.equal(layers(root, 'check', '--site', 'plain').code, 0);

  const used = layerSite(root, 'measured', {
    'src/layouts/Site.astro':
      "---\nimport Analytics from '../components/analytics/Analytics.astro';\nimport data from '../data/analytics.json';\n---\n<Analytics config={data} />\n",
  });
  assert.equal(layers(root, 'prune', '--site', 'measured').code, 0);
  assert.ok(existsSync(join(used, 'src/components/analytics/Analytics.astro')));
});

test('add analytics restores the layer from the starter and refuses when it exists', () => {
  const root = layerFactory();
  const dir = layerSite(root, 'again');
  rmSync(join(dir, 'src/components/analytics'), { recursive: true });
  const added = layers(root, 'add', 'analytics', '--site', 'again');
  assert.equal(added.code, 0, added.err);
  assert.match(added.out, /added the analytics components/);
  assert.ok(existsSync(join(dir, 'src/components/analytics/client.ts')));
  const again = layers(root, 'add', 'analytics', '--site', 'again');
  assert.equal(again.code, 1);
  assert.match(again.err, /already exists/);
});
