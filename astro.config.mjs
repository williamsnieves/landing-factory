import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A prospect landing (src/data/prospect.json says "prospect", written by scripts/prospect.mjs) is a design proposal for
// a business that has not bought yet: the sitemap lists no page and dist/_headers gets X-Robots-Tag: noindex for every
// path. robots.txt keeps Allow: / so crawlers can read the noindex. A site without the file is unchanged.
function isProspect() {
  try {
    const file = fileURLToPath(
      new URL('./src/data/prospect.json', import.meta.url),
    );
    return JSON.parse(readFileSync(file, 'utf8')).status === 'prospect';
  } catch {
    return false;
  }
}

// Writes dist/sitemap.xml and the Sitemap: line of dist/robots.txt after the build. It reads the built pages, so
// the sitemap lists exactly the indexable ones: a page with <meta name="robots" content="noindex">, 404.html and
// /directions/ are left out. URLs are absolute when `site` is set, root-relative otherwise (the report warns).
// A post-build step instead of a src/pages endpoint because a page's noindex flag is a BaseLayout prop, which an
// endpoint cannot read. No dependency: this is plain node.
function seoFiles() {
  let site;
  return {
    name: 'seo-files',
    hooks: {
      'astro:config:done': ({ config }) => {
        site = config.site;
      },
      'astro:build:done': ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const paths = [];
        const walk = (folder, prefix) => {
          for (const entry of readdirSync(folder, { withFileTypes: true })) {
            if (entry.isDirectory())
              walk(`${folder}/${entry.name}`, `${prefix}${entry.name}/`);
            else if (entry.name.endsWith('.html')) {
              const rel = `${prefix}${entry.name}`;
              if (rel === '404.html' || rel.startsWith('directions/')) continue;
              const head = readFileSync(`${folder}/${entry.name}`, 'utf8');
              if (/<meta[^>]+name=["']robots["'][^>]*noindex/i.test(head))
                continue;
              paths.push(
                entry.name === 'index.html' ? `/${prefix}` : `/${rel}`,
              );
            }
          }
        };
        walk(root, '');
        const escape = (text) =>
          text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const prospect = isProspect();
        const urls = (prospect ? [] : paths)
          .sort()
          .map(
            (path) =>
              `  <url><loc>${escape(site ? new URL(path, site).href : path)}</loc></url>`,
          );
        writeFileSync(
          `${root}/sitemap.xml`,
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
        );
        if (prospect) {
          // The header joins the existing /* block: Cloudflare Pages served only the last of two /* blocks
          // (2026-11-04), which dropped the security headers of the first one.
          const headers = `${root}/_headers`;
          const lines = existsSync(headers)
            ? readFileSync(headers, 'utf8').trimEnd().split('\n')
            : [];
          const header = '  X-Robots-Tag: noindex';
          const block = lines.findIndex((line) => line.trim() === '/*');
          if (block === -1) lines.push('', '/*', header);
          else lines.splice(block + 1, 0, header);
          writeFileSync(headers, `${lines.join('\n').trim()}\n`);
        }
        if (site) {
          const file = `${root}/robots.txt`;
          const base = existsSync(file)
            ? readFileSync(file, 'utf8').trimEnd()
            : 'User-agent: *\nAllow: /';
          if (!/^sitemap:/im.test(base))
            writeFileSync(
              file,
              `${base}\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`,
            );
        }
        logger.info(`sitemap.xml: ${urls.length} page(s)`);
      },
    },
  };
}

// Lead forms (docs/forms.md): a site whose legal data (src/data/legal.json, written from the brief by
// scripts/legal.mjs) says a form posts to Web3Forms opens that origin, and only that one, in form-action and
// connect-src. A site with a Brevo newsletter form opens the exact origin of each form action
// (https://<id>.sibforms.com, no wildcard) in form-action only: the form is a plain POST, nothing is fetched.
// These directives also restrict forms to 'self' and the provider. A site without such a form (and the starter,
// which has no legal.json) gains nothing: no directive is added. public/_headers carries no CSP beyond
// frame-ancestors, so it does not change.
function formDirectives(
  file = fileURLToPath(new URL('./src/data/legal.json', import.meta.url)),
) {
  try {
    const forms = JSON.parse(readFileSync(file, 'utf8')).processing?.forms;
    const web3forms = forms?.providers?.includes('web3forms');
    // Only a well-formed https origin on sibforms.com is ever written into the policy.
    const brevo = (forms?.newsletter?.actionOrigins ?? []).filter((origin) => {
      try {
        const url = new URL(origin);
        return (
          url.protocol === 'https:' &&
          url.origin === origin &&
          url.hostname.endsWith('.sibforms.com') &&
          url.hostname.length > '.sibforms.com'.length
        );
      } catch {
        return false;
      }
    });
    const formAction = [
      "'self'",
      ...(web3forms ? ['https://api.web3forms.com'] : []),
      ...brevo,
    ];
    return {
      directives:
        web3forms || brevo.length
          ? [`form-action ${formAction.join(' ')}`]
          : [],
      connect: web3forms ? ['https://api.web3forms.com'] : [],
    };
  } catch {
    // no legal data: the site has no form
  }
  return { directives: [], connect: [] };
}

// Analytics (docs/analytics.md): a site whose src/data/analytics.json (written from the brief by
// scripts/analytics.mjs) names a provider opens exactly the origins that provider needs, and nothing else. The
// layer's client.ts injects every script, so these origins are the whole third-party surface. Keep this table in
// step with PROVIDERS in scripts/lib/analytics.mjs (tests/analytics-csp.test.mjs compares them). A site without the
// file, and the starter, gains nothing.
export const ANALYTICS_ORIGINS = {
  cloudflareToken: {
    script: ['https://static.cloudflareinsights.com'],
    connect: ['https://cloudflareinsights.com'],
    img: [],
  },
  ga4: {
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
  metaPixel: {
    script: ['https://connect.facebook.net'],
    connect: ['https://www.facebook.com'],
    img: ['https://www.facebook.com'],
  },
};

export function analyticsOrigins(
  file = fileURLToPath(new URL('./src/data/analytics.json', import.meta.url)),
) {
  const out = { script: [], connect: [], img: [] };
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    for (const [field, origins] of Object.entries(ANALYTICS_ORIGINS)) {
      if (typeof data[field] !== 'string' || data[field].trim() === '')
        continue;
      for (const kind of Object.keys(out))
        for (const origin of origins[kind])
          if (!out[kind].includes(origin)) out[kind].push(origin);
    }
  } catch {
    // no analytics data: the site measures nothing
  }
  for (const list of Object.values(out)) list.sort();
  return out;
}

// One directive per name: the forms' and the analytics' connect-src origins share a single connect-src (a second
// directive with the same name would be ignored). The starter's policy has no default-src, img-src or connect-src,
// so adding one narrows it: 'self' stays, and img-src keeps data: as well.
export function cspDirectives({ legalFile, analyticsFile } = {}) {
  const forms = formDirectives(legalFile);
  const analytics = analyticsOrigins(analyticsFile);
  const connect = [...new Set([...forms.connect, ...analytics.connect])];
  return [
    ...forms.directives,
    ...(connect.length ? [`connect-src 'self' ${connect.join(' ')}`] : []),
    ...(analytics.img.length
      ? [`img-src 'self' data: ${analytics.img.join(' ')}`]
      : []),
  ];
}

const analyticsScripts = analyticsOrigins().script;

// Static output: deployable to Cloudflare Pages without an adapter.
export default defineConfig({
  output: 'static',
  integrations: [react(), seoFiles()],
  security: {
    // Content-Security-Policy from Astro's built-in support: every inline script and style Astro emits is
    // hashed and written to a <meta http-equiv="content-security-policy"> tag per page, so an injected inline
    // script cannot run. Never add 'unsafe-inline' to scriptDirective: if a script is blocked, add its origin
    // to scriptDirective.resources instead. frame-ancestors cannot be set in a meta tag, so public/_headers
    // keeps it as a response header.
    csp: {
      directives: ["base-uri 'self'", "object-src 'none'", ...cspDirectives()],
      // Only a site with analytics adds script origins ('self' first: resources replace Astro's default).
      ...(analyticsScripts.length
        ? { scriptDirective: { resources: ["'self'", ...analyticsScripts] } }
        : {}),
      styleDirective: {
        // Style attributes (style="--x: 1" for custom properties, set by components and by the motion layer)
        // cannot be hashed, so style-src-attr keeps 'unsafe-inline'. Injected style is far less dangerous than
        // injected script, and <style> and <link> elements stay restricted to 'self' and hashes.
        resources: [
          "'self'",
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
