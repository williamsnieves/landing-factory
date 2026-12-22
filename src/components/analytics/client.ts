// Progressive enhancement of <Analytics /> (docs/analytics.md). An Astro-processed module script (bundled, hashed by
// the CSP), loaded only on pages with the component. It is the only place that creates third-party scripts, so the
// built HTML has no third-party <script src>; it spells out no host: the URLs come from the component's markup (the
// beacon's `data-cf-src`, and the inert `data-consent-src` placeholders of GA4 and the Meta Pixel). Without it nothing
// loads and the banner stays hidden.
//
// Rules: the Cloudflare beacon (cookieless) loads at once. Google Analytics loads only after "analytics" consent and
// the Meta Pixel only after "advertising" consent (GA4 basic consent mode: gtag is not loaded before consent). The
// choice is stored in localStorage under `lf-consent` ({ version, date, categories }); another version asks again.
// Withdrawing stops future loading, tells a loaded gtag or fbq, and deletes the _ga*, _gid and _fbp cookies.

type Category = 'analytics' | 'advertising';
type Categories = Record<Category, boolean>;

interface Choice {
  version: string;
  date: string;
  categories: Categories;
}

interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const STORAGE_KEY = 'lf-consent';
const GA_COOKIE = /^(_ga($|_)|_gid$|_gat)/;
const META_COOKIE = /^_fb[pc]$/;

const NONE: Categories = { analytics: false, advertising: false };

function readChoice(version: string): Choice | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Choice>;
    if (parsed?.version !== version || typeof parsed.categories !== 'object')
      return null;
    return {
      version,
      date: String(parsed.date ?? ''),
      categories: {
        analytics: parsed.categories?.analytics === true,
        advertising: parsed.categories?.advertising === true,
      },
    };
  } catch {
    return null; // blocked or corrupt storage: no choice, the banner shows and nothing loads
  }
}

function storeChoice(choice: Choice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  } catch {
    // storage blocked: the choice holds for this page only
  }
}

function inject(src: string, attributes: Record<string, string> = {}): void {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  for (const [name, value] of Object.entries(attributes))
    script.setAttribute(name, value);
  document.head.append(script);
}

function loadCloudflare(src: string, token: string): void {
  inject(src, {
    defer: '',
    'data-cf-beacon': JSON.stringify({ token }),
  });
}

/** Consent Mode v2 signals for the categories granted. */
function consentSignals(categories: Categories): Record<string, string> {
  const ads = categories.advertising ? 'granted' : 'denied';
  return {
    analytics_storage: categories.analytics ? 'granted' : 'denied',
    ad_storage: ads,
    ad_user_data: ads,
    ad_personalization: ads,
  };
}

let gaLoaded = false;

function loadGoogle(id: string, src: string, categories: Categories): void {
  if (gaLoaded) {
    window.gtag?.('consent', 'update', consentSignals(categories));
    return;
  }
  gaLoaded = true;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params -- gtag.js reads the Arguments object of each call, not an array
    window.dataLayer?.push(arguments);
  };
  window.gtag('consent', 'default', consentSignals(NONE));
  window.gtag('consent', 'update', consentSignals(categories));
  window.gtag('js', new Date());
  window.gtag('config', id);
  inject(src);
}

let metaLoaded = false;

function loadMeta(id: string, src: string): void {
  if (metaLoaded) {
    window.fbq?.('consent', 'grant');
    return;
  }
  metaLoaded = true;
  if (!window.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.queue = [];
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    window.fbq = fbq;
    window._fbq = window._fbq ?? fbq;
  }
  window.fbq('init', id);
  window.fbq('track', 'PageView');
  inject(src);
}

/** Delete first-party cookies whose name matches, on the host and on each parent domain the page may write. */
function deleteCookies(pattern: RegExp): void {
  const names = document.cookie
    .split(';')
    .map((part) => part.split('=')[0].trim())
    .filter((name) => name && pattern.test(name));
  const labels = window.location.hostname.split('.');
  const domains = labels.map((_, index) => labels.slice(index).join('.'));
  for (const name of names) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
    for (const domain of domains)
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}`;
  }
}

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-analytics]');
  if (!root || root.dataset.analyticsReady) return;
  root.dataset.analyticsReady = 'true';
  const { cfToken, cfSrc, ga4, metaPixel, consentVersion } = root.dataset;
  if (cfToken && cfSrc) loadCloudflare(cfSrc, cfToken);
  // The gated script URLs, rendered by the component as inert placeholders.
  const gated = (provider: string) =>
    root.querySelector<HTMLElement>(`[data-consent-provider="${provider}"]`)
      ?.dataset.consentSrc ?? '';
  const gaSrc = gated('ga4');
  const metaSrc = gated('meta');

  const banner = document.querySelector<HTMLElement>('[data-consent-banner]');
  if (!banner || !consentVersion) return;
  const panel = banner.querySelector<HTMLElement>('[data-consent-panel]');
  const settings = banner.querySelector<HTMLButtonElement>(
    '[data-consent-settings]',
  );
  const title = banner.querySelector<HTMLElement>('[data-consent-title]');
  const switches = [
    ...banner.querySelectorAll<HTMLInputElement>('[data-consent-category]'),
  ];
  const openers = [
    ...document.querySelectorAll<HTMLButtonElement>('[data-consent-open]'),
  ];
  let current = readChoice(consentVersion);
  let opener: HTMLElement | null = null;

  const apply = (categories: Categories) => {
    if (ga4 && gaSrc && categories.analytics)
      loadGoogle(ga4, gaSrc, categories);
    if (metaPixel && metaSrc && categories.advertising)
      loadMeta(metaPixel, metaSrc);
  };

  const withdraw = (before: Categories, after: Categories) => {
    if (before.analytics && !after.analytics) deleteCookies(GA_COOKIE);
    if (before.advertising && !after.advertising) {
      deleteCookies(META_COOKIE);
      if (metaLoaded) window.fbq?.('consent', 'revoke');
    }
    if (gaLoaded) window.gtag?.('consent', 'update', consentSignals(after));
  };

  const setPanel = (open: boolean) => {
    if (panel) panel.hidden = !open;
    settings?.setAttribute('aria-expanded', String(open));
  };

  const show = (focus: boolean) => {
    const categories = current?.categories ?? NONE;
    for (const input of switches)
      input.checked =
        categories[input.dataset.consentCategory as Category] === true;
    setPanel(false);
    banner.hidden = false;
    if (focus) title?.focus();
  };

  const hide = () => {
    banner.hidden = true;
    setPanel(false);
    opener?.focus();
    opener = null;
  };

  const choose = (categories: Categories) => {
    const before = current?.categories ?? NONE;
    current = {
      version: consentVersion,
      date: new Date().toISOString(),
      categories,
    };
    storeChoice(current);
    withdraw(before, categories);
    apply(categories);
    hide();
  };

  banner
    .querySelector('[data-consent-accept]')
    ?.addEventListener('click', () =>
      choose({ analytics: true, advertising: true }),
    );
  banner
    .querySelector('[data-consent-reject]')
    ?.addEventListener('click', () => choose({ ...NONE }));
  banner.querySelector('[data-consent-save]')?.addEventListener('click', () => {
    const categories = { ...NONE };
    for (const input of switches)
      categories[input.dataset.consentCategory as Category] = input.checked;
    choose(categories);
  });
  settings?.addEventListener('click', () => setPanel(panel?.hidden === true));
  // A banner reopened from "Cookie settings" closes with Escape; the first one waits for a choice (no cookie wall:
  // the page stays usable behind it either way).
  banner.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && current) {
      event.preventDefault();
      hide();
    }
  });
  for (const button of openers) {
    button.hidden = false;
    button.addEventListener('click', () => {
      opener = button;
      show(true);
    });
  }

  if (current) apply(current.categories);
  else show(false);
}

init();

export {};
