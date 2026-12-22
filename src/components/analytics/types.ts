// The shape of src/data/analytics.json, written by `node scripts/analytics.mjs write --site <slug>` from the brief.
// Empty strings stand for a provider the site does not use. See docs/analytics.md.

export interface AnalyticsConfig {
  version: number;
  /** The page language the texts default to (`en` or `es`; other languages show English). */
  language: string;
  /** Cloudflare Web Analytics site token: cookieless, loaded without consent. */
  cloudflareToken: string;
  /** GA4 measurement ID: loaded only after "analytics" consent. */
  ga4: string;
  /** Meta Pixel ID: loaded only after "advertising" consent. */
  metaPixel: string;
  /** The consent-based providers (`ga4`, `meta`, `ga4+meta`); a stored choice with another version is asked again. */
  consentVersion: string;
  /** Where the banner links the privacy policy (default locale). */
  privacyPath: string;
  /** Multi-locale sites only. */
  defaultLocale?: string;
  locales?: { locale: string; privacyPath: string }[];
}
