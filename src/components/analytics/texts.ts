// Texts of the consent banner and the "Cookie settings" control in English and Spanish (docs/analytics.md).
// Any other locale shows English. Plain language, no pressure: "Accept all" and "Reject all" weigh the same.

export type AnalyticsLanguage = 'en' | 'es';

export interface AnalyticsTexts {
  /** aria-label of the banner region. */
  region: string;
  title: string;
  /** First-layer text naming the providers in use. */
  intro: (providers: { ga4: boolean; meta: boolean }) => string;
  privacyLink: string;
  accept: string;
  reject: string;
  settings: string;
  save: string;
  legend: string;
  analytics: { label: string; help: string };
  advertising: { label: string; help: string };
  /** The footer control that reopens the banner (the privacy policy names it the same way). */
  cookieSettings: string;
}

const EN: AnalyticsTexts = {
  region: 'Cookie consent',
  title: 'Cookies on this website',
  intro: ({ ga4, meta }) => {
    const uses = [
      ga4 && 'Google Analytics to understand how the website is used',
      meta && 'the Meta Pixel to measure and target our ads',
    ].filter(Boolean);
    return `With your consent we use ${uses.join(' and ')}. None of them loads until you choose, and you can change your choice at any time with "Cookie settings" at the foot of the page.`;
  },
  privacyLink: 'Read the privacy policy',
  accept: 'Accept all',
  reject: 'Reject all',
  settings: 'Settings',
  save: 'Save choices',
  legend: 'Choose what to allow',
  analytics: {
    label: 'Analytics',
    help: 'Google Analytics: visit statistics, cookies _ga and _ga_<id>.',
  },
  advertising: {
    label: 'Advertising',
    help: 'Meta Pixel: ad measurement and targeting, cookie _fbp.',
  },
  cookieSettings: 'Cookie settings',
};

const ES: AnalyticsTexts = {
  region: 'Consentimiento de cookies',
  title: 'Cookies en este sitio web',
  intro: ({ ga4, meta }) => {
    const uses = [
      ga4 && 'Google Analytics para entender cómo se usa el sitio web',
      meta && 'el Píxel de Meta para medir y dirigir nuestros anuncios',
    ].filter(Boolean);
    return `Con tu consentimiento usamos ${uses.join(' y ')}. No se carga ninguno hasta que elijas, y puedes cambiar tu elección en cualquier momento en "Configuración de cookies", al pie de la página.`;
  },
  privacyLink: 'Leer la política de privacidad',
  accept: 'Aceptar todas',
  reject: 'Rechazar todas',
  settings: 'Configurar',
  save: 'Guardar selección',
  legend: 'Elige qué permitir',
  analytics: {
    label: 'Analítica',
    help: 'Google Analytics: estadísticas de visitas, cookies _ga y _ga_<id>.',
  },
  advertising: {
    label: 'Publicidad',
    help: 'Píxel de Meta: medición y segmentación de anuncios, cookie _fbp.',
  },
  cookieSettings: 'Configuración de cookies',
};

const TEXTS: Record<AnalyticsLanguage, AnalyticsTexts> = { en: EN, es: ES };

export const analyticsTexts = (locale?: string): AnalyticsTexts =>
  TEXTS[(locale ?? 'en').split('-')[0] as AnalyticsLanguage] ?? EN;
