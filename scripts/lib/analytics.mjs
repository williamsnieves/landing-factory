// Analytics providers of the factory (design: openspec/changes/add-analytics/design.md): what each one is called, the
// consent category it needs, the origins its CSP needs, the hosts it requests and the cookies it sets. Read by
// scripts/analytics.mjs (the data file), scripts/legal.mjs (the privacy policy), the landing report, QA and
// check-landing. astro.config.mjs keeps its own copy of the CSP origins (a site cannot import from scripts/);
// tests/analytics-csp.test.mjs asserts both agree.

/** The localStorage key of the visitor's choice. Strictly necessary: it only records the choice itself. */
export const CONSENT_STORAGE_KEY = 'lf-consent';

/**
 * The providers, in the order the privacy policy names them. `field` is the brief and data-file key, `consent` the
 * category the banner asks for (null: no consent, no cookies), `hosts` the request hosts (a host matches itself and
 * its subdomains) and `cookies` the first-party cookie names it sets.
 */
export const PROVIDERS = [
  {
    id: 'cloudflare',
    field: 'cloudflareToken',
    label: 'Cloudflare Web Analytics',
    consent: null,
    csp: {
      script: ['https://static.cloudflareinsights.com'],
      connect: ['https://cloudflareinsights.com'],
      img: [],
    },
    hosts: ['cloudflareinsights.com'],
    script: 'https://static.cloudflareinsights.com/beacon.min.js',
    cookies: [],
  },
  {
    id: 'ga4',
    field: 'ga4',
    label: 'Google Analytics',
    consent: 'analytics',
    csp: {
      script: ['https://www.googletagmanager.com'],
      connect: [
        'https://*.google-analytics.com',
        'https://*.analytics.google.com',
        'https://www.googletagmanager.com',
      ],
      img: [
        'https://*.google-analytics.com',
        'https://*.analytics.google.com',
        'https://www.googletagmanager.com',
      ],
    },
    hosts: [
      'googletagmanager.com',
      'google-analytics.com',
      'analytics.google.com',
      'doubleclick.net',
    ],
    script: 'https://www.googletagmanager.com/gtag/js',
    cookies: [/^_ga($|_)/, /^_gid$/, /^_gat/],
  },
  {
    id: 'meta',
    field: 'metaPixel',
    label: 'Meta Pixel',
    consent: 'advertising',
    csp: {
      script: ['https://connect.facebook.net'],
      connect: ['https://www.facebook.com'],
      img: ['https://www.facebook.com'],
    },
    hosts: ['connect.facebook.net', 'facebook.com'],
    script: 'https://connect.facebook.net/en_US/fbevents.js',
    cookies: [/^_fbp$/, /^_fbc$/],
  },
];

export const providerById = (id) => PROVIDERS.find((p) => p.id === id);

/** Providers that need consent: their hosts must not be requested and their cookies not set before it. */
export const CONSENT_PROVIDERS = PROVIDERS.filter((p) => p.consent);

/** Does `hostname` equal `host` or end with `.host`? */
export const hostIs = (hostname, host) => {
  const h = String(hostname).toLowerCase();
  return h === host || h.endsWith(`.${host}`);
};

/** The provider a request host belongs to, or null. */
export function providerOfHost(hostname) {
  return (
    PROVIDERS.find((p) => p.hosts.some((h) => hostIs(hostname, h))) ?? null
  );
}

/** Is this a cookie name a consent-based provider sets (`_ga`, `_ga_<id>`, `_gid`, `_fbp`, ...)? */
export const isConsentCookie = (name) =>
  CONSENT_PROVIDERS.some((p) => p.cookies.some((re) => re.test(name)));

/** The provider ids an analytics data object uses, in PROVIDERS order. */
export const providersOf = (data) =>
  PROVIDERS.filter((p) => String(data?.[p.field] ?? '').trim() !== '').map(
    (p) => p.id,
  );

/**
 * The CSP origins an analytics data object needs: { script, connect, img }, each sorted and unique.
 * Empty lists for a site without analytics.
 */
export function cspOrigins(data) {
  const out = { script: new Set(), connect: new Set(), img: new Set() };
  for (const id of providersOf(data)) {
    const { csp } = providerById(id);
    for (const kind of Object.keys(out))
      for (const origin of csp[kind]) out[kind].add(origin);
  }
  return Object.fromEntries(
    Object.entries(out).map(([kind, set]) => [kind, [...set].sort()]),
  );
}

/** The consent version: the sorted consent-based providers (`ga4`, `meta`, `ga4+meta`), or '' without any. */
export const consentVersion = (ids) =>
  CONSENT_PROVIDERS.filter((p) => ids.includes(p.id))
    .map((p) => p.id)
    .join('+');
