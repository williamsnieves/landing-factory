// QA for analytics and consent (design: openspec/changes/add-analytics/design.md, section 6).
//
// Interception: every browser context QA opens answers requests to the analytics providers (Google Analytics, Meta,
// Cloudflare Web Analytics) locally, with an empty script for scripts and 204 otherwise, so QA never contacts them;
// the request events still fire, so the checks below can see what a page asked for.
//
// Checks (group `consent`, `--skip consent`):
//   consent-first-load  the first load of every page requests no GA or Meta host and sets no _ga*, _gid or _fbp cookie
//   consent-banner      a page with [data-consent-banner] shows it on a first visit
//   consent-reject      after "Reject all": still no GA or Meta request or cookie, and the choice is stored
//   consent-accept      after "Accept all" (a fresh context): the provider scripts the page declares are requested
import {
  CONSENT_PROVIDERS,
  CONSENT_STORAGE_KEY,
  PROVIDERS,
  hostIs,
  isConsentCookie,
} from '../lib/analytics.mjs';

/** Every host of every analytics provider (a host matches itself and its subdomains). */
export const ANALYTICS_HOSTS = [...new Set(PROVIDERS.flatMap((p) => p.hosts))];

export const isAnalyticsHost = (hostname) =>
  ANALYTICS_HOSTS.some((host) => hostIs(hostname, host));

/** A host of a provider that needs consent (GA4 or Meta). */
export const isConsentHost = (hostname) =>
  CONSENT_PROVIDERS.some((p) => p.hosts.some((host) => hostIs(hostname, host)));

/** Chrome flag that makes every analytics host unresolvable (Lighthouse's Chrome has no request interception). */
export const HOST_RESOLVER_FLAG = `--host-resolver-rules=${ANALYTICS_HOSTS.flatMap(
  (host) => [`MAP ${host} ~NOTFOUND`, `MAP *.${host} ~NOTFOUND`],
).join(', ')}`;

/** Answer every request of a browser context to an analytics host locally. */
export async function interceptAnalytics(context) {
  await context.route(
    (url) => isAnalyticsHost(url.hostname),
    (route) =>
      route.fulfill(
        route.request().resourceType() === 'script'
          ? {
              status: 200,
              contentType: 'application/javascript',
              headers: { 'access-control-allow-origin': '*' },
              body: '',
            }
          : {
              status: 204,
              headers: { 'access-control-allow-origin': '*' },
              body: '',
            },
      ),
  );
}

/** A browser whose every new context intercepts the analytics hosts. */
export function withAnalyticsInterception(browser) {
  return new Proxy(browser, {
    get(target, property) {
      if (property === 'newContext')
        return async (...args) => {
          const context = await target.newContext(...args);
          await interceptAnalytics(context);
          return context;
        };
      const value = target[property];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** Does the HTML carry the consent banner of the analytics layer? */
export const hasConsentBanner = (html) =>
  /\sdata-consent-banner(?![\w-])/.test(String(html));

/** The consent-based providers a page declares on its [data-analytics] element: { ga4, meta }. */
export function declaredProviders(html) {
  const tag = /<[a-z]+\b[^>]*\sdata-analytics(?![\w-])[^>]*>/i.exec(
    String(html),
  )?.[0];
  return {
    ga4: Boolean(tag && /\sdata-ga4=["'][^"']+["']/.test(tag)),
    meta: Boolean(tag && /\sdata-meta-pixel=["'][^"']+["']/.test(tag)),
  };
}

/** The consent-relevant part of a privacy record: GA or Meta hosts requested and consent cookies set. */
export function trackingOf({ hosts = [], cookies = [] }) {
  return {
    hosts: hosts.filter(isConsentHost).sort(),
    cookies: [
      ...new Set(cookies.map((c) => c.name).filter(isConsentCookie)),
    ].sort(),
  };
}

/** consent-first-load from the 1440 px privacy record: { pass, hosts, cookies }, failures appended. */
export function firstLoadResult(privacy, path, failures) {
  const { hosts, cookies } = trackingOf({
    hosts: privacy.thirdPartyHosts,
    cookies: privacy.cookies,
  });
  for (const host of hosts)
    failures.push({
      check: 'consent-first-load',
      page: path,
      viewport: privacy.viewport,
      metric: 'request',
      measured: host,
      threshold: 'no GA or Meta request before consent',
      message: `${path} requested ${host} at first load, before any consent`,
    });
  for (const name of cookies)
    failures.push({
      check: 'consent-first-load',
      page: path,
      viewport: privacy.viewport,
      metric: 'cookie',
      measured: name,
      threshold: 'no _ga*, _gid or _fbp cookie before consent',
      message: `${path} set the cookie ${name} at first load, before any consent`,
    });
  return { pass: !hosts.length && !cookies.length, hosts, cookies };
}

/** Request recorder of one page: every URL it asked for (intercepted requests included). */
function recordUrls(page) {
  const urls = [];
  page.on('request', (request) => urls.push(request.url()));
  return urls;
}

const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

/** Open the page in a fresh context and wait for the banner. Returns { context, page, urls, visible }. */
async function firstVisit(browser, url, timeoutMs) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  // Answer the provider hosts locally in this context only (the rest of QA relies on HOST_RESOLVER_FLAG).
  await interceptAnalytics(context);
  const page = await context.newPage();
  const urls = recordUrls(page);
  await page.goto(url, { waitUntil: 'load' });
  const visible = await page
    .locator('[data-consent-banner]')
    .first()
    .waitFor({ state: 'visible', timeout: timeoutMs })
    .then(() => true)
    .catch(() => false);
  return { context, page, urls, visible };
}

async function storedChoice(page) {
  try {
    return await page.evaluate((key) => {
      try {
        return JSON.parse(window.localStorage.getItem(key) ?? 'null');
      } catch {
        return null;
      }
    }, CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** The script URLs "Accept all" must request for the declared providers. */
export const expectedScripts = (declared) =>
  [
    declared.ga4 && {
      provider: 'ga4',
      host: 'www.googletagmanager.com',
      path: '/gtag/js',
    },
    declared.meta && {
      provider: 'meta',
      host: 'connect.facebook.net',
      path: '/fbevents.js',
    },
  ].filter(Boolean);

/**
 * The reject and accept checks of a page with the consent banner. `browser` must intercept the analytics hosts
 * (withAnalyticsInterception). Returns { declared, banner, reject, accept }; failures are appended.
 */
export async function runConsentChecks({
  browser,
  url,
  path,
  html,
  failures,
  timeoutMs = 5000,
}) {
  const declared = declaredProviders(html);
  const fail = (check, metric, measured, threshold, message) =>
    failures.push({
      check,
      page: path,
      viewport: 1440,
      metric,
      measured,
      threshold,
      message,
    });

  // Reject all
  const reject = { pass: false, hosts: [], cookies: [], stored: null };
  let banner = false;
  {
    const { context, page, urls, visible } = await firstVisit(
      browser,
      url,
      timeoutMs,
    );
    banner = visible;
    try {
      if (!visible) {
        fail(
          'consent-banner',
          'visible',
          false,
          'visible on a first visit',
          `${path} has the consent banner markup but it is not shown on a first visit`,
        );
      } else {
        await page.click('[data-consent-reject]');
        await page.waitForTimeout(1000);
        const tracking = trackingOf({
          hosts: urls.map(hostOf),
          cookies: await context.cookies(),
        });
        reject.hosts = tracking.hosts;
        reject.cookies = tracking.cookies;
        reject.stored = await storedChoice(page);
        const categories = reject.stored?.categories ?? {};
        for (const host of reject.hosts)
          fail(
            'consent-reject',
            'request',
            host,
            'no GA or Meta request after "Reject all"',
            `${path} requested ${host} after "Reject all"`,
          );
        for (const name of reject.cookies)
          fail(
            'consent-reject',
            'cookie',
            name,
            'no _ga*, _gid or _fbp cookie after "Reject all"',
            `${path} set the cookie ${name} after "Reject all"`,
          );
        const storedOk =
          reject.stored !== null &&
          categories.analytics === false &&
          categories.advertising === false;
        if (!storedOk)
          fail(
            'consent-reject',
            'storage',
            reject.stored,
            `${CONSENT_STORAGE_KEY} with both categories false`,
            `${path} did not store the rejection in localStorage ${CONSENT_STORAGE_KEY}`,
          );
        reject.pass =
          !reject.hosts.length && !reject.cookies.length && storedOk;
      }
    } finally {
      await context.close();
    }
  }

  // Accept all, in a fresh context
  const accept = { pass: false, requested: [], missing: [] };
  if (banner) {
    const { context, page, urls } = await firstVisit(browser, url, timeoutMs);
    try {
      const expected = expectedScripts(declared);
      const waits = expected.map((script) =>
        page
          .waitForRequest(
            (request) => {
              let u;
              try {
                u = new URL(request.url());
              } catch {
                return false;
              }
              return (
                u.hostname === script.host && u.pathname.endsWith(script.path)
              );
            },
            { timeout: timeoutMs },
          )
          .then(() => true)
          .catch(() => false),
      );
      await page.click('[data-consent-accept]');
      const seen = await Promise.all(waits);
      accept.requested = [
        ...new Set(urls.map(hostOf).filter(isConsentHost)),
      ].sort();
      accept.missing = expected
        .filter((_, index) => !seen[index])
        .map((s) => `${s.host}${s.path}`);
      for (const missing of accept.missing)
        fail(
          'consent-accept',
          'request',
          null,
          missing,
          `${path} did not request ${missing} after "Accept all"`,
        );
      if (!expected.length)
        fail(
          'consent-accept',
          'declared',
          null,
          'data-ga4 or data-meta-pixel on [data-analytics]',
          `${path} shows a consent banner but declares no GA4 or Meta Pixel ID`,
        );
      accept.pass = expected.length > 0 && accept.missing.length === 0;
    } finally {
      await context.close();
    }
  }
  return { declared, banner, reject, accept };
}
