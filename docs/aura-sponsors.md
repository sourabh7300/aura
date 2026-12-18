# AURA — the sponsor sheet

A one-page ask, with numbers and the commands that prove them. No sponsor should
have to take a claim on trust.

- **GitHub Sponsors (LIVE, 17 Dec 2026):** <https://github.com/sponsors/sourabh7300>
- **Sponsor by email:** <aashoksingh577@gmail.com> (subject: `AURA sponsorship`)
- **Proof page:** <https://aura-live-81185.web.app/proof.html>
- **Landing + sponsor strip:** <https://sourabh7300.github.io/aura/index.html#sponsor>
- **Outreach kit (who to ask + messages):** [`docs/aura-sponsor-outreach.md`](aura-sponsor-outreach.md)

## Current status — 17 Dec 2026

- The GitHub Sponsors profile is **Active**. The dashboard shows
  "Your profile is live at https://github.com/sponsors/sourabh7300" and
  "All requirements have been met". `https://github.com/sponsors/sourabh7300`
  returns HTTP 200.
- `.github/FUNDING.yml` has `github: sourabh7300`, so the **Sponsor** button shows on
  the repository.
- Still recommended on the GitHub dashboard: **turn on two-factor authentication**
  (Account → Settings → Password and authentication). It protects the payout account.
- Check the dashboard once: **Sponsors → Sponsor tiers** should list the tiers below,
  and **Payouts / tax** should be complete before the first sponsor arrives.
- What is honestly true today: a new project (1 GitHub star, 1 Microsoft Store app,
  114 automated checks passing, live on GitHub Pages and Firebase). The pitch is a
  working product and a proof page, not traction. Never inflate these numbers.

## What AURA is

A desktop-first assistant built by one developer in India. It works without AI
credits: notes, tasks, flashcards, focus timer, calculator, converter, CSV/Excel
reader. With AI it chats in English/Hinglish/other languages, reads files with
citations, searches the live web, and speaks. The Windows agent ("AURA Desktop")
actually controls the PC by voice — opens any installed app, volume, windows,
typing, screenshots, files, power with confirmation, reminders and phone control on
the same Wi-Fi.

## The numbers a sponsor can check

| Number | What it means | Check |
|---|---|---|
| 114 checks pass | Every suite green before a deploy | `node verify.js` |
| 25/25 · 100% · grade A+ | Product-layer benchmark (identity, script, grounding, evidence gate, memory) | `node aura-backend/benchmark.js` |
| Live build stamp | The code answering is the code in the repo | `node aura-backend/check-live-build.js` |
| Capabilities live / total | Which features work now, and what is missing | `curl …/v1/capabilities` |
| Desktop checks 64/64 | Bridge allowlist, voice parser, jobs, phone remote | `node tools/desktop-agent-check.js` |
| No vendor name on the identity card | The card names no model or lab | `node aura-backend/identity.test.js` |

## Tiers (live on GitHub Sponsors)

| Tier | USD / month | What the sponsor gets |
|---|---|---|
| Supporter | $5 | Name in the Backers list once they agree |
| Backer | $100 | Name plus a monthly one-page report: uptime, score, what shipped |
| Partner | $500 | A named capability lane (for example "live sources"), a monthly demo call, a link on the proof page |
| Founding partner | $2,000 | Public credit on the proof page and in `GET /v1/identity`, roadmap shaped around their use case inside the privacy rules |

One-time: any amount, same as Supporter. GitHub Sponsors is live for both monthly
and one-time payments.

## What the money buys

One developer, so a sponsor's money converts to shipped features almost directly.
In order:

1. **A model budget that holds a real load.** Today the pool shares a few keys and
   falls back when one is rate-limited. A sponsor budget removes that ceiling for a
   public test month. (Groq and Mistral keys also expire 21–24 Dec 2026 and must be
   renewed either way.)
2. **Memory that survives a restart.** The lesson ring forgets on boot. Persisting
   it, owner-scoped and purgeable, closes the biggest stated limit.
3. **A public demo a stranger can open.** No key, no account: one question, the
   identity card beside it, the score under it.
4. **Accessibility work.** Sign language input and a camera read for users who
   cannot type. It already runs on-device; a sponsor pays for the polish and the
   test devices.
5. **A signed Windows build and a clean installer** for AURA Desktop (voice + PC
   control) so users do not need Python or a terminal.

## Grants and sponsor programs — what fits, what does not

Verified on official pages on 17 Dec 2026. **License check first:** the current
`LICENSE` is source-available (view and demo only), not OSI open source. Programs
marked "needs OSS" require changing the core license to MIT/Apache-2.0 — that is the
owner's decision, not a paperwork trick.

| Program | What it gives | Apply | Needs OSS? | Fit today |
|---|---|---|---|---|
| GitHub Sponsors | Monthly / one-time from individuals and companies, paid through Stripe Connect | <https://github.com/sponsors/sourabh7300> | No (active now) | **Yes, live** |
| FOSS United Project Grants (India) | Up to ₹6 lakh per grant for FOSS projects and individual developers in India | Form: <https://fossunited.org/grants/apply/new> · questions: <grants@fossunited.org> | Yes (FOSS in India) | After open-sourcing, or ask them directly |
| Neon Open Source Program | Monthly cash sponsorship through GitHub Sponsors for a 6-month term from a $200K+/year pool, plus Neon and AI Gateway credits (up to $5,000 each) | Form on <https://neon.com/programs/open-source#openSource-form> | Yes (OSI-approved license, active repo, GitHub Sponsors enabled) | After open-sourcing |
| Sentry for Open Source | Sponsored Sentry plan (errors, logs, traces, replays, cron) — product credits, not cash | <https://sentry.io/for/open-source/> | Yes (or GitHub Education Pack for students / non-profits) | After open-sourcing or via student pack |
| Cloudflare Project Alexandria | Recurring annual Cloudflare credits for non-commercial OSS projects | <https://www.cloudflare.com/lp/project-alexandria/> | Yes (non-profit basis) | After open-sourcing |
| JetBrains OSS / student licenses | Free JetBrains tool licenses for OSS projects or students | <https://www.jetbrains.com/community/opensource/> | OSS or student | Check with GitHub Student Pack first |
| NLnet (NGI / Restack) | Project grants; next call deadline 3 Jan 2027, 12:00 CET | <https://nlnet.nl/propose> | Yes + strong European dimension | Usually low fit for an India-only project |

Action order: (1) keep GitHub Sponsors live and share it; (2) decide on open-source
license; (3) if yes, submit Neon and FOSS United in the same week; (4) save Sentry,
Cloudflare and JetBrains as follow-ups. Details and copy-paste messages are in
[`docs/aura-sponsor-outreach.md`](aura-sponsor-outreach.md).

## What is not for sale

- No user text, no camera frame, no microphone audio.
- No badge that says a capability works when it does not. The ledger would fail its
  own test.
- No claim on the identity card that a command cannot prove.
- No ads, no tracking pixels, no third-party file SDK.

## How to say yes

- **Sponsor on GitHub:** <https://github.com/sponsors/sourabh7300>
- **Email:** <aashoksingh577@gmail.com> (subject: `AURA sponsorship`)
- **In the app:** **Settings → Support AURA** has the same links, a live status line
  and share buttons; it names every backer once they agree.
- To add a sponsor after they agree: add `{name, url, tier}` to `SPONSORS` in
  `pages-block.html` and the name under Backers here, then publish.

## Backers

No backers yet. The first name goes here and in the app.

## GitHub Sponsors profile — already done / still do once

Done (17 Dec 2026): profile published and live; bank/tax through GitHub + Stripe
Connect handled; `SPONSORS` tiers ready; `.github/FUNDING.yml` enabled.

Still do on GitHub (one minute each):

1. **Enable two-factor authentication** on `sourabh7300` — the dashboard shows this
   as the remaining suggestion.
2. Open **Sponsors → Sponsor tiers** and confirm the four tiers above are visible and
   active.
3. Open **Sponsors → Payouts** and check the payout account shows no warning.
4. Pin the repository on the GitHub profile and add the Sponsor button check
   (`https://github.com/sourabh7300/aura` → Sponsor).

### The money facts (GitHub docs, checked Dec 2026)

- India is a supported region for receiving GitHub Sponsors payouts.
- Personal-account sponsorships have no GitHub fee: 100% goes to the developer.
  Organization sponsorships pay up to 6% (3% card + 3% GitHub).
- Payouts go through Stripe Connect to the bank account on file.
- First payout arrives about 60 days after the first sponsorship starts, then
  monthly (dates vary by country).
- With zero sponsors the balance is $0. Sponsorship is not a salary.
- The owner pays local income tax on the amount received; GitHub issues no tax
  form to non-U.S. developers.
