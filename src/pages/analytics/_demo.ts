// Demo data of the /analytics/ pages of the starter (docs/analytics.md). The starter has no brief and no
// src/data/analytics.json, so the values below are fixtures: a measurement ID and a pixel ID in the right shape that
// belong to no account. No Cloudflare token, so nothing is requested at load. Tests and QA answer every request to
// Google, Meta and Cloudflare locally and never reach them. A real landing passes its own src/data/analytics.json.
import type { AnalyticsConfig } from '../../components/analytics/types';
import type { LegalData } from '../../components/legal/texts';

/** Demo only. Not a real GA4 property. */
export const DEMO_GA4 = 'G-DEMO000000';
/** Demo only. Not a real Meta Pixel. */
export const DEMO_META_PIXEL = '000000000000000';

export const DEMO_ANALYTICS: AnalyticsConfig = {
  version: 1,
  language: 'en',
  cloudflareToken: '',
  ga4: DEMO_GA4,
  metaPixel: DEMO_META_PIXEL,
  consentVersion: 'ga4+meta',
  privacyPath: '/analytics/privacy/',
};

/**
 * The CSP origins of the demo's providers, added to the two demo pages only (Astro's CSP runtime API). A real site
 * gets them from astro.config.mjs, which reads src/data/analytics.json; the starter has none, so its policy is
 * unchanged on every other page.
 */
export const DEMO_CSP = {
  script: ['https://www.googletagmanager.com', 'https://connect.facebook.net'],
  connect: [
    'https://*.google-analytics.com',
    'https://*.analytics.google.com',
    'https://www.googletagmanager.com',
    'https://www.facebook.com',
  ],
};

/** The part of Astro's CSP runtime API the demo uses. */
interface CspApi {
  insertScriptResource: (resource: string) => void;
  insertDirective: (directive: `connect-src ${string}`) => void;
}

/** Add the demo providers' origins to the CSP of the page being rendered ('self' first: a resource replaces the default). */
export function addDemoCsp(csp: CspApi | undefined): void {
  if (!csp) return;
  csp.insertScriptResource("'self'");
  for (const origin of DEMO_CSP.script) csp.insertScriptResource(origin);
  csp.insertDirective(`connect-src 'self' ${DEMO_CSP.connect.join(' ')}`);
}

/** The privacy policy of the demo: a fixture holder, rendered by the starter's legal components. */
export const DEMO_LEGAL: LegalData = {
  version: 1,
  language: 'en',
  business: { name: 'Demo Studio', domain: '' },
  markets: ['EU'],
  pages: ['privacy'],
  unknownMarkets: [],
  holder: {
    name: 'Demo Studio (fixture, not a real company)',
    taxId: '',
    address: '',
    email: 'privacy@example.com',
    register: '',
  },
  privacyContact: 'privacy@example.com',
  processing: {
    analytics: 'cookies',
    forms: false,
    embeds: [],
    analyticsProviders: ['ga4', 'meta'],
  },
  hosting: { target: 'cloudflare-pages', name: 'Cloudflare Pages' },
  thirdPartyHosts: [],
  pending: [],
};
