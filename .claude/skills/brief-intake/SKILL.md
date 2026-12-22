---
name: brief-intake
description: 'Interview a customer and write a validated requirement file, sites/<slug>/brief.json: business and offer (products, prices), audience, goal and calls to action with real URLs, tone, language, contact data, the customer''s own assets, brand constraints, references liked and disliked, legal constraints and the deploy target. Reads what already exists (a brief.json, pasted text, a document, a list of public links), asks only for what is missing, a few questions at a time and in the language the user writes in, confirms what it understood and marks what the customer left to the agent as assumed. Never invents facts, prices, reviews, ratings or results. Use when the user runs /brief-intake <slug> or asks to capture, collect, start or complete the brief or requirement of a landing before generating it. Interactive only: not run by claude -p. Not for building the landing (use new-landing).'
user-invocable: true
argument-hint: '<slug> [--lang es]'
---

# brief-intake

Capture what a customer wants once, in `sites/<slug>/brief.json`, so that `/new-landing` reads it instead of guessing. This skill is an interview and it is **interactive only**: it needs a person to answer, so it is never started by `claude -p` or by `scripts/new-landing.sh`. The file it writes is validated by `scripts/brief.mjs`; the schema is in `scripts/lib/brief-schema.mjs` (read it for the exact fields).

Read `CLAUDE.md` first. Two languages are kept apart:

- **Interview language**: whatever the user writes in (Spanish, English or any other). Never assume one; answer and ask in the language of their latest messages, and switch if they switch.
- **Page language** (`language` in `brief.json`, a tag such as `es` or `en-GB`): the language of the landing's copy. It may differ from the interview language (a customer can be interviewed in English for a Spanish page). Ask for it explicitly. Only if the user does not say, default it to the interview language and add `{ "field": "language", "reason": "..." }` to `assumed`. A landing may be written in more than one language: see "The languages question".

Field names, notes about the process and everything you write into the repo besides customer values are in English; the customer's own values (names, descriptions, labels, tone words) stay in the words they gave.

## Rules that never bend

- **Never invent** prices, product names, reviews, ratings, testimonials, results, awards, certifications, years of experience, addresses, phone numbers, emails, opening hours or quotes. A value the customer did not give is either left empty or, when the customer asks you to choose it, written and listed in `assumed` with the reason.
- **Empty beats made up.** If the customer does not know, leave the field empty and move on. A field in `assumed` must hold a value (an assumption is a value chosen for the customer); a missing value stays empty and is not listed.
- Only what the customer stated, pasted or linked goes in as their fact. Public links you read (when the network policy allows) are material to quote back for confirmation, not facts to copy in silently.
- Regulated niches (health, dental, legal, finance, supplements) get the same copy rules as `/new-landing`: no promises of results, no diagnosis or treatment claims, no invented reviews or credentials. Ask about required legal notices and write them in `legal`.
- Never access a private link around its access control (a Drive folder that asks for a login): record it as an asset `url` and tell the customer the owner has to fetch the files.
- Ask 2 to 4 questions at a time, grouped by topic, never the whole form at once. Never ask again for something the material already answered.

## The map question

Asked right after the address (`brief missing` lists `contact.geo` only when the brief has an address). Give one line of why: the page shows the place as a map made from OpenStreetMap, with a marker, an attribution and directions links, and visitors send no request to any map service.

1. **Coordinates.** "What are the coordinates of the place? Open openstreetmap.org, right-click the exact spot, choose "Show address", and read the latitude and longitude (for example 41.6563, -0.8784)." Write them as numbers in `contact.geo` (`lat` -90..90, `lng` -180..180, optional `zoom` 12..18, default 16: 16 is street level). Never geocode an address yourself, never look the place up in a search service and never guess coordinates from the address or the city: no Nominatim and no other lookup. A customer who cannot read them leaves the field empty and the page keeps the address as text.
2. **Interactive map** (optional). "Do you also want a button that loads an interactive map?" Write `contact.mapInteractive: true` only when they say yes (default false). Say in one line that loading it connects the visitor to openstreetmap.org after the click, so the privacy policy names OpenStreetMap; it needs a legal market (see "The legal step").
3. **Prospects.** On a prospect brief `contact.geo` is a fact like the address: record where the coordinates were read in `prospect.sources`, or list `contact.geo` in `assumed` when the owner chose them.

## Steps

1. **Start or resume.** If `sites/<slug>/brief.json` exists, read it and continue from it. Otherwise run `node scripts/brief.mjs init --site <slug> [--lang <tag>] [--niche "<one line>"]` (it creates `sites/<slug>/` holding only `brief.json`; `new-site --allow-existing-docs` accepts that folder later). Never use `--force` without the customer's say-so.
2. **Read what exists.** Take whatever the customer gives (pasted text, a file, an old brief, public links) and fill the fields it states, using the customer's wording. Local files (logo, photos) are asset entries with a `path` relative to `sites/<slug>/`; put the files there. A link goes in an asset's `url`.
3. **Find the gaps.** Run `node scripts/brief.mjs missing --site <slug>`. It lists empty required fields first, then recommended ones in this topic order, each with a question hint:
   business, offer (name, price, currency, link per product), proof (see "The proof question"), page languages (one or more; see "The languages question"), audience (who, needs, objections and awareness; see "The awareness question"), goal (primary and secondary action with real URLs), tone, contact (email, phone, address, map coordinates, hours, social; see "The map question"), legal identity (markets, holder, privacy contact, data processing; see "The legal step"), lead forms (see "The forms question"), search (the phrase customers type into Google, the area served; see "The search question"), assets (own logo, photos, videos, documents, with owner and permission), brand (colors and fonts to keep, how striking the look should be (see "The impact question"), what to avoid, AI-generated images and, for a personal brand, an AI portrait of the owner; see "The AI images question" and "The owner portrait question"), references (liked with why, disliked with why), legal notices (regulated niche, notices, constraints), deploy (target and domain).
   When the business has not hired the user yet (a proposal to show it), ask "The prospect question" right after the business questions and follow its rules for the rest.
4. **Ask the next 2 to 4 questions** from the first topics that still have gaps, in the user's language, with a short reason when it helps ("so the page can show your real prices"). Offer to skip: "if you don't know, leave it and we will mark it as a placeholder".
5. **Write and validate after every answer.** Update `brief.json`, then run `node scripts/brief.mjs validate --site <slug>`. Fix the errors it names (each gives the field path and what is expected) before asking more. Required fields that are still empty are expected until you have asked for them.
6. **Mark choices as assumed.** When the customer says "you choose" for something (the tone, the headline angle, a placeholder price), write the value and add `{ "field": "<dotted.path>", "reason": "<why, who confirms>" }` to `assumed`. Dotted paths look like `tone`, `contact.hours`, `offer[0].price`. Anything the customer skips stays empty.
7. **Liked references.** For each liked URL, check `patterns/` for a matching sheet and set `sheet` to its slug when one exists. Without a sheet, tell the customer that `/analyze-reference <url>` can create one (the domain may need adding to the network allow list) and leave `sheet` empty.
8. **Confirm.** Run `node scripts/brief.mjs summary --site <slug>`, read it back in the user's language (assumed values are marked), and ask for a final confirmation or corrections. Apply corrections, validate again.
9. **Finish.** Run `node scripts/brief.mjs validate --site <slug>` and `node scripts/brief.mjs missing --site <slug>`. Report what is still empty (and will become placeholders marked as examples on the page), then tell the user the next command:

   `npm run new-landing -- <slug> --brief sites/<slug>/brief.json`

   (or `--refs` to add pattern sheets, `--auto` to skip the proposal checkpoint). Do not start the landing yourself, and never commit, push or deploy.

A filled `brief.json` written by hand (a form the customer completed) is accepted the same way: validate it, run `missing`, ask only about the gaps.

## The proof question

Asked right after the offer: "Do you have real proof the page can show: testimonials from customers, figures you can stand behind, credentials, awards or press mentions?" Give the reason in one line: the page shows proof only if it exists, and nothing is invented, so with none it simply shows none.

- Each entry of `proof` is `{ kind, text, source? }` with `kind` one of `testimonial`, `figure`, `credential`, `award` or `press`. `text` is the customer's own words, copied as given (a testimonial with the name the customer allows, a figure as they state it). `source` is an optional `https` link where the proof can be checked (a review page, an article, a registry).
- Never suggest, draft or "improve" proof, never fill it from similar businesses, and never put it in `assumed` (validation fails: "proof cannot be assumed"). If the customer has none, leave `proof` empty and say the page will show no proof.
- At most 10 entries. On a prospect brief each entry needs a `source` (the page where the owner read it); without one it is not recorded.

## The awareness question

Asked with the audience questions, in plain words: "When someone lands on this page, what do they already know? (a) they do not yet realise they have the problem, (b) they know the problem but not that solutions exist, (c) they know solutions exist but not yours, (d) they know your product and are comparing, (e) they already want it and only need the terms." Map the answer to `audience.awareness`: (a) `unaware`, (b) `problem-aware`, (c) `solution-aware`, (d) `product-aware`, (e) `most-aware`. It steers the order of the copy. If the customer is unsure or says "you choose", write the value you think fits and add `{ "field": "audience.awareness", "reason": "..." }` to `assumed` (this one may be assumed); if they skip it, leave it empty and the copy planner will assume `problem-aware` and say so.

## The languages question

Asked once the page language is known (after the business and offer questions), as: "Should the page be in one language or more?" Give the reason in one line: a page in two or more languages gets one version per language, each written for its readers (not a word-for-word translation), a language switcher and the right metadata for search engines.

- **One language:** write `languages: ["<language>"]` so the question is answered; nothing else changes.
- **More than one:** write every language as a lowercase tag in `languages` (`["en", "es"]`), with the page `language` as the default one (it is served at the root; the others under `/<tag>/`) and part of the list. Ask which is the default if it is not clear, and tell the customer that the factory writes the copy in each language and the customer should have a native speaker read it. Tags are lowercase (`pt-br`, not `pt-BR`). Validation fails on a duplicate or when the default is missing from the list.
- The legal pages (when a market is named) are generated in every language; the legal text templates exist for English and Spanish, any other language gets English texts until someone translates them.
- Never assume it: if the customer does not say, record one language (the page `language`).

## The legal step

Asked right after the contact data, because it decides which legal pages the landing needs. Give one line of why with each question, in the user's language.

1. **Markets.** "Where will you sell or promote this (countries)?" Why: the countries decide which legal pages the page needs (a privacy policy for the EU, a legal notice as well for Spain). Write `legal.markets` as `EU` or ISO 3166-1 codes in capitals (`ES`, `DE`, `US`). If the customer names no country, leave it empty: the landing is then generated with its legal requirements marked unknown.
2. **Holder** (only when a market is named). "Who runs the page: the legal name of the person or company, the tax id (NIF, CIF, VAT number), the address and an email?" Why: the legal notice and the privacy policy must show who is responsible. Also ask for the register entry when the holder is a company (`legal.holder.register`) and for the email that handles privacy requests (`legal.privacyContact`; it may be the holder's email).
3. **Data processing.** "Will the page use analytics, forms or embeds such as video or maps?" Why: analytics and embeds may set cookies, which needs a consent mechanism; no cookies means no banner. Write `legal.processing.analytics` (`none`, `cookieless` or `cookies`), `forms` (true or false) and the embed names in `embeds`.

Never assume holder identity data. `legal.holder.*` and `legal.privacyContact` are what the customer says, nothing else: never write them from a guess, from the business contact data or from another customer, and never list them in `assumed` (validation fails with "holder identity data cannot be assumed"). When the customer does not know the tax id yet, leave it empty: the legal pages then show a visible pending legal review marker and the landing report fails until the value is given. The processing answers may be assumed when the customer says "you choose".

Tell the customer once that the generated pages and the checks support compliance and are not legal advice, and that a lawyer should review them before the page goes live in production.

## The forms question

Asked right after the legal step, because a form needs a market and `legal.processing.forms: true` for its privacy policy to exist. Ask it as: "Do you want a form on the page (a valuation request, a contact form, a call back request, a quote request)?" Give the reason in one line: leads arrive in your inbox through a hosted form service (Web3Forms), with no server of ours; without an account the form opens a prefilled WhatsApp message instead.

1. **Whether and what.** Up to 3 forms. For each, write `forms[]` with an `id` (a slug such as `valuation`), `purpose` (`valuation`, `contact`, `callback` or `quote`), `fields` from the closed list (`name`, `email`, `phone`, `address`, `postcode`, `propertyType`, `size`, `message`, `preferredTime`; ask for as few as the purpose needs) and `provider` (`web3forms`, or `whatsapp` when the customer prefers to receive messages there). Labels and texts are the component's, in the page language: never ask for free-text field definitions.
2. **The access key.** For `web3forms`, ask for the customer's access key. Explain how to get one: they create a free key at web3forms.com with the email address that should receive the leads (the key is public by design: it can only send mail to that address). Never invent, guess or reuse a key from another customer, and never list it in `assumed` (validation fails with "a form access key cannot be assumed"). When the customer has none yet, leave `accessKey` empty: the landing then renders the WhatsApp fallback and the report warns until the key is added. A WhatsApp number (`contact.phone`, or the primary action's wa.me link) is needed for the fallback.
3. **Legal.** When the customer wants a form, make sure `legal.markets` is named and set `legal.processing.forms` to `true` (validation fails otherwise). Say once that the privacy policy will name Web3Forms (a service of Web3Creative, India, with servers in the United States) as a processor, and that production forms need the customer's own domain (some free platform subdomains are blocked by the service).

4. **Newsletter.** Ask: "Do you want a newsletter sign-up box (news, offers, a launch list)?" Give the reason in one line: sign-ups go to the customer's own Brevo account (a French company with servers in the EU; free plan of 300 emails a day), which keeps the list, sends the confirmation email and handles unsubscribes. If yes, write one `forms[]` entry with `purpose` `newsletter`, `provider` `brevo`, `fields` `["email"]` (add `"name"` only if they want a first name; nothing else is allowed) and ask for the `action`. Explain how to get it: in Brevo, create a sign-up form (Contacts > Forms) with **Double confirmation** turned on (the page and the privacy policy say the visitor gets a confirmation email, and in Spain the double opt-in is the evidence of consent), open Share > HTML embed code and copy the `action` of the `<form>` tag (`https://<id>.sibforms.com/serve/...`). Never invent, guess or reuse an action URL of another customer, and never list it in `assumed` (validation fails: the customer's form cannot be assumed). When the customer has no Brevo form yet, leave `action` empty: the landing then shows no newsletter box and Decisions says so. Sending campaigns stays in Brevo's dashboard; the factory never uses Brevo's API or keys. Same legal step as above (market and `legal.processing.forms: true`); say once that the privacy policy will name Brevo (Sendinblue SAS, France, data stored in the EU).

If the customer wants no form, leave `forms` empty.

## The analytics question

Asked right after the forms question, because the answer decides `legal.processing.analytics` and whether the page shows a cookie banner. Ask it as: "Do you want visit statistics? Do you run Google or Meta ads?" Never assume the answer, and never assume an ID. Give the reason in one line: visit counts without cookies need no banner; Google Analytics and the Meta Pixel set cookies, so the page asks every visitor first with a banner (Accept all, Reject all, Settings) and loads nothing from Google or Meta before a yes. Guide: `docs/analytics.md`.

1. **Visit statistics without cookies.** When they only want to know how many people visit: Cloudflare Web Analytics. They create a site in the Cloudflare dashboard (Analytics & Logs > Web Analytics, add the domain, choose the manual JavaScript setup) and copy the `token` from the snippet (32 hexadecimal characters). Write it in `analytics.cloudflareToken` and set `legal.processing.analytics` to `cookieless`. On Cloudflare Pages tell them to leave the automatic setup off (our page loads the beacon itself; an injected one would be blocked by its security policy).
2. **Google ads or Google Analytics.** Ask for the GA4 measurement ID (`G-` and letters and digits; Admin > Data streams > the web stream). Write it in `analytics.ga4`.
3. **Meta ads (Facebook, Instagram).** Ask for the Meta Pixel ID (15 or 16 digits; Events Manager > the dataset). Write it in `analytics.metaPixel`.
4. **Legal.** With GA4 or the Meta Pixel set `legal.processing.analytics` to `cookies` (validation names the mismatch otherwise) and make sure `legal.markets` is named, so the privacy policy exists and names Google (Google Ireland Limited) and Meta (Meta Platforms Ireland Limited), their cookies and the transfer to the United States. A Cloudflare token can sit next to them. Say once that the banner and the policy support compliance and are not legal advice.

The IDs appear in the page source (they are not secrets), but they are the customer's own accounts: never invent, guess or reuse one from another customer, and never list them in `assumed` (validation fails with "an analytics ID cannot be assumed"). When the customer does not have an ID yet, leave it empty and say what is missing. A prospect brief (`prospect.status: "prospect"`) never gets GA4 or a Meta Pixel (nobody can consent for the business yet); skip steps 2 and 3. If the customer wants no statistics, leave `analytics` out and `legal.processing.analytics` at `none`.

## The search question

Asked after the legal step and before the assets, because it decides the title, the main heading and the structured data of the page. Give one line of why: the page is written around the phrase customers search for, and the area decides the local search markup.

1. **Primary keyword.** "What would a customer type into Google to find you?" Write one natural phrase in `seo.primaryKeyword` (for example "valoración de vivienda en Valencia"), in the language of the page. Extra phrases go in `seo.keywords` (at most 10).
2. **Service area** (listed by `brief missing` when the brief has an address or a city). "Which cities or regions do you serve?" Write them in `seo.serviceArea` (at most 10).
3. **Schema type.** Choose the closest `seo.schemaType` from the closed list (`LocalBusiness`, `ProfessionalService`, `RealEstateAgent`, `FinancialService`, `Dentist`, `MedicalClinic`, `Restaurant`, `Bakery`, `Store`, `Organization`, `Person`, `SoftwareApplication`, `Event`) and confirm it with the customer; validation names the allowed types when one is wrong.

Never invent keywords, search volumes, rankings or an area the customer did not name. When the customer says "you choose", write the keyword and list it in `assumed` (`seo.primaryKeyword`); the proposal then marks it as assumed. Leave a skipped answer empty.

## The impact question

Asked with the brand questions, after the colours and fonts. It is about the look, not the words: "How striking should the page look?" Explain the three answers in plain words, in the user's language: `quiet` (restrained: order and space carry the page, nothing shouts), `balanced` (calm surface with one deliberate moment that people remember) and `bold` (a strong, memorable look with big type and strong colour). Say that this is separate from the tone of the copy: a calm, serious clinic can still have a bold look. Write `brand.impact` as `quiet`, `balanced` or `bold`.

Never assume the answer while you interview. When the customer says "you choose", write the level you recommend and list `brand.impact` in `assumed` with the reason (it may be assumed, unlike a consent). When the customer does not answer, leave it empty: the build then uses `balanced` and says so in the proposal.

## The AI images question

Asked with the brand questions. Ask it as: "May the page use AI-generated illustrations (never photos of your people or products)?" Give the reason in one line: the factory can generate abstract art, textures and generic scenes with an AI image model, every such image is recorded and the page says so, and AI images never stand in for your real team, products, customers or results. Write `brand.aiImages` as `allowed` or `not-allowed`.

Never assume it. `brand.aiImages` is the customer's decision: never write it from a guess or a default and never list it in `assumed` (validation fails with "AI-image consent cannot be assumed"). When the customer does not answer, leave it empty: an empty value counts as not allowed and no AI image is generated for that landing.

## The owner portrait question

Asked only for a personal brand: the business is a person (a portfolio, a freelancer, a consultant, a creator). When the customer says so, write `business.personalBrand: true` (the customer's statement, not a guess); `brief missing` lists `brand.ownerPortrait` only then. Ask it with the AI images question, as: "May the page show an AI-generated portrait of you, which you made and approve? It is always labeled as AI, never as a photo." Give the reason in one line: it is the only AI image allowed to show a person, the customer supplies the file (the factory never generates a face), and the page says it is AI-generated. Write `brand.ownerPortrait` as `allowed` or `not-allowed`; it only takes effect when `brand.aiImages` is also `allowed`.

Never assume it. `brand.ownerPortrait` is the owner's decision: never write it from a guess or a default and never list it in `assumed` (validation fails with "owner-portrait consent cannot be assumed"). When the customer does not answer, leave it empty: an empty value counts as not allowed. For a business that is not a person, do not ask.

## The prospect question

Asked right after the first business questions, as: "Is this for a business that has already hired you, or one you want to show a proposal to?" Give the reason in one line: a page built for a business that has not bought yet is a design proposal, so it stays out of search engines, says it is not the business's website and uses only facts with a public source.

- **Customer.** Leave `prospect` out. Nothing here applies.
- **Prospect.** Write `prospect.status: "prospect"` and ask for the source of each fact: for every filled fact field (`business.name`, `business.city`, `business.country`, each `contact` value, each offer's name, price and URL, `goal.primary.url`) ask which public page shows it and on what date it was read, and add `{ "field": "<dotted.path>", "url": "https://...", "retrieved": "YYYY-MM-DD" }` to `prospect.sources`. A value the owner chose and the business never published goes in `assumed` instead, never in both. Do not read the business's site yourself to fill facts: the owner records what they saw. `node scripts/brief.mjs missing --site <slug>` lists a source question per uncovered fact.
- **Do not ask or write** assets, brand colors or fonts, AI-image or owner-portrait consent, the legal holder, the privacy contact or forms: a prospect has no brand to keep and nobody has consented, and validation fails with "a prospect landing cannot use the prospect's brand" or "a prospect cannot consent". `legal.markets` is allowed.
- **Sold.** When the business becomes a customer the owner runs `node scripts/prospect.mjs sold --site <slug>`, then this interview is run again for their real data, assets and consent.

## Field notes

- `goal.primary.label` is the one action the page drives; its `url` may be `https://`, `mailto:` or `tel:`.
- Prices are strings as the customer says them (`"29"`, `"29,90"`), with `currency` apart (`"EUR"`). The final check looks for each product name and price on the built page.
- `assets[].owner` and `permission` say who owns a file and what they allow; they feed `CREDITS.md`. A public credit line only appears when the customer asks for it.
- `references.disliked` entries become "avoid" notes for the design; `brand.keep` and `brand.avoid` constrain the palette and fonts.
- `deploy.target` is one of `cloudflare-pages`, `vercel`, `netlify`, `vps`, `shared-hosting`, `undecided`; today only Cloudflare Pages deploys (CI), the field records the wish.
