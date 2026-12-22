#!/usr/bin/env node
// Write the analytics data of a site from its brief.
//
//   node scripts/analytics.mjs write --site <slug>
//   node scripts/analytics.mjs check --site <slug>
//
// Reads sites/<slug>/brief.json and writes sites/<slug>/src/data/analytics.json: the Cloudflare Web Analytics token,
// the GA4 measurement ID, the Meta Pixel ID, the consent version (the consent-based providers, so a change of
// providers asks the visitor again) and the path of the privacy page in each locale. The analytics layer
// (src/components/analytics/) renders it and astro.config.mjs opens the CSP origins it needs; the site never reads
// brief.json. A brief with no analytics ID writes nothing. `check` writes nothing and exits 1 when the file is stale.
// Like legal.json, the output is stable under Prettier.
//
// The IDs are public by design (they appear in the page source) but are the customer's own: never invented.
// Exit codes: 0 ok / up to date, 1 stale (check) or invalid brief, 2 bad usage or unreadable brief.
// Design: openspec/changes/add-analytics/design.md, section 2.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import {
  briefLocales,
  formatErrors,
  validateBrief,
} from './lib/brief-schema.mjs';
import { PROVIDERS, consentVersion, providersOf } from './lib/analytics.mjs';
import { SLUG_PATTERN } from './lib/sites.mjs';
import { localePages, renderLegalJson, templateLanguage } from './legal.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * The analytics data of a brief, or null when it names no provider.
 * `privacyPath` is where the banner links the privacy policy (the legal components' slug for the page language).
 */
export function analyticsData(brief) {
  const ids = Object.fromEntries(
    PROVIDERS.map((p) => [p.field, text(brief.analytics?.[p.field])]),
  );
  const providers = providersOf(ids);
  if (!providers.length) return null;
  const { defaultLocale, locales, multilingual } = briefLocales(brief);
  const pages = localePages(
    multilingual ? locales : [defaultLocale || 'en'],
    defaultLocale || 'en',
    ['privacy'],
  );
  return {
    version: 1,
    language: templateLanguage(brief.language).language,
    ...ids,
    consentVersion: consentVersion(providers),
    privacyPath: pages[0].paths.privacy,
    ...(multilingual
      ? {
          defaultLocale,
          locales: pages.map((page) => ({
            locale: page.locale,
            privacyPath: page.paths.privacy,
          })),
        }
      : {}),
  };
}

class UsageError extends Error {}

/** The file content a brief gives, or null without a provider. */
export const analyticsContent = (brief) => {
  const data = analyticsData(brief);
  return data ? renderLegalJson(data) : null;
};

/**
 * Compute (and with check=false, write) sites/<slug>/src/data/analytics.json.
 * Returns { state: 'none' | 'ok' | 'stale' | 'written', path, data, content }.
 */
export function syncAnalytics({ slug, root = ROOT, check = false }) {
  if (!SLUG_PATTERN.test(slug ?? ''))
    throw new UsageError(`invalid site slug "${slug}"`);
  const siteDir = join(root, 'sites', slug);
  if (!existsSync(siteDir))
    throw new UsageError(`sites/${slug} does not exist`);
  const briefPath = join(siteDir, 'brief.json');
  if (!existsSync(briefPath))
    throw new UsageError(
      `sites/${slug}/brief.json does not exist (run /brief-intake ${slug})`,
    );
  let brief;
  try {
    brief = JSON.parse(readFileSync(briefPath, 'utf8'));
  } catch (error) {
    throw new UsageError(
      `sites/${slug}/brief.json is not valid JSON: ${error.message}`,
    );
  }
  const errors = validateBrief(brief, { baseDir: siteDir });
  if (errors.length) {
    const failure = new Error(
      `sites/${slug}/brief.json is invalid:\n${formatErrors(errors)}`,
    );
    failure.code = 'INVALID_BRIEF';
    throw failure;
  }
  const path = join(siteDir, 'src/data/analytics.json');
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const data = analyticsData(brief);
  if (!data)
    return {
      state: current === null ? 'none' : 'stale',
      path,
      data: null,
      content: null,
    };
  const content = renderLegalJson(data);
  if (current === content) return { state: 'ok', path, data, content };
  if (check) return { state: 'stale', path, data, content };
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  return { state: 'written', path, data, content };
}

const HELP = `Usage: node scripts/analytics.mjs <write|check> --site <slug>

Builds sites/<slug>/src/data/analytics.json from the brief's analytics section: the Cloudflare Web
Analytics token (cookieless), the GA4 measurement ID and the Meta Pixel ID (both only after consent),
the consent version and the privacy page path. The analytics layer and astro.config.mjs read it.

  write           write the file
  check           write nothing; exit 1 when the file is stale against the brief
  --site <slug>   the site (required)
  --help          show this help

A brief without an analytics ID writes nothing. IDs are never invented. Guide: docs/analytics.md.
Exit codes: 0 ok, 1 stale (check) or invalid brief, 2 bad usage or unreadable brief.`;

export function main(argv, io = console, root = null) {
  const factoryRoot = root ?? resolve(process.env.LANDING_FACTORY_ROOT || ROOT);
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        site: { type: 'string' },
        help: { type: 'boolean' },
      },
    });
  } catch (error) {
    io.error(`analytics: ${error.message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    io.log(HELP);
    return 0;
  }
  const [command, ...extra] = positionals;
  if (!['write', 'check'].includes(command) || extra.length) {
    io.error(`analytics: give one command, write or check\n\n${HELP}`);
    return 2;
  }
  if (!values.site) {
    io.error(`analytics: --site <slug> is required\n\n${HELP}`);
    return 2;
  }
  const where = `sites/${values.site}/src/data/analytics.json`;
  try {
    const result = syncAnalytics({
      slug: values.site,
      root: factoryRoot,
      check: command === 'check',
    });
    if (result.state === 'none') {
      io.log(
        `analytics: sites/${values.site}/brief.json names no analytics ID: nothing to write`,
      );
      return 0;
    }
    if (result.state === 'stale' && result.data === null) {
      io.error(
        `analytics: ${where} exists but the brief names no analytics ID; remove the file or add the IDs to the brief`,
      );
      return 1;
    }
    if (result.state === 'stale') {
      io.error(
        `analytics: ${where} is out of date. Run: node scripts/analytics.mjs write --site ${values.site}`,
      );
      return 1;
    }
    io.log(
      result.state === 'written'
        ? `analytics: wrote ${where}`
        : `analytics: ${where} is up to date`,
    );
    io.log(
      `analytics: providers ${providersOf(result.data).join(', ')}${result.data.consentVersion ? `; consent banner for ${result.data.consentVersion}` : '; no consent banner (cookieless)'}`,
    );
    return 0;
  } catch (error) {
    if (error.code === 'INVALID_BRIEF') {
      io.error(`analytics: ${error.message}`);
      return 1;
    }
    if (error instanceof UsageError) {
      io.error(`analytics: ${error.message}`);
      return 2;
    }
    throw error;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main(process.argv.slice(2));
}
