// The provider script URLs of the analytics layer (docs/analytics.md). Rendered by <Analytics /> into the page as
// data attributes: the Cloudflare beacon on the [data-analytics] element, GA4 and the Meta Pixel as inert
// `data-consent-src` placeholders that client.ts turns into scripts only after consent. client.ts spells out no host,
// like the maps layer, so the landing report sees these loads as gated. Keep the origins in step with astro.config.mjs.

export const SCRIPT_URLS = {
  cloudflare: 'https://static.cloudflareinsights.com/beacon.min.js',
  ga4: 'https://www.googletagmanager.com/gtag/js',
  meta: 'https://connect.facebook.net/en_US/fbevents.js',
} as const;
