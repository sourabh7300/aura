# AURA — the sponsor sheet

A one-page ask, with numbers and the commands that prove them. No sponsor should
have to take a claim on trust.

Public proof page: `https://aura-live-81185.web.app/proof.html`
Live numbers: `https://aura-backend-jomj.onrender.com/v1/scorecard`

## What AURA is

A voice-first, multimodal assistant built by one developer. You speak, sign or show
a page to the camera and it answers in your own language and script. It is not a
wrapper around a named model: it never presents itself as one.

The part that is worth money is not a model. It is the layer around a rented model:
a guard that refuses a vendor identity leak, a memory that keeps a correction, an
evidence gate that refuses a stale figure, a capability ledger that names what is
missing, and a build stamp that proves the live host runs this code.

## The numbers a sponsor can check

| Number | What it means | Check |
|---|---|---|
| 25/25 · 100% · grade A+ | The product layer still passes every frozen failure case | `node aura-backend/benchmark.js` |
| All suites green | Syntax, guard, memory, mesh, security, layout, before a deploy | `node verify.js` |
| Live build stamp | The code answering is the code in the repo | `node aura-backend/check-live-build.js` |
| Capabilities live / total | Which features work now, and what is missing | `curl …/v1/capabilities` |
| No vendor name | The identity card names no model or lab | `node aura-backend/identity.test.js` |

The benchmark is not a model benchmark. The weights are rented, so the cases test
the layer this build owns: identity guard, script guard, grounding, evidence gate,
lesson memory.

## What the money buys

One developer, so a sponsor's money converts to shipped features almost directly.
In order:

1. **A model budget that holds a real load.** Today the pool shares a few keys and
   falls back when one is rate-limited. A sponsor budget removes that ceiling for a
   public test month.
2. **Memory that survives a restart.** The lesson ring forgets on boot. Persisting
   it, owner-scoped and purgeable, closes the biggest stated limit.
3. **A public demo a stranger can open.** No key, no account: one question, the
   identity card beside it, the score under it. This is the asset that makes the
   next sponsor say yes.
4. **Accessibility work.** Sign language input and a camera read for users who
   cannot type. It already runs on-device; a sponsor pays for the polish and the
   test devices.

## Tiers

| Tier | Amount | What the sponsor gets |
|---|---|---|
| Supporter | any | Name in `docs/aura-sponsors.md` under Backers, once they agree |
| Backer | $100 / month | The line above, plus a monthly one-page report: uptime, score, what shipped |
| Partner | $500 / month | A named capability lane (for example "live sources"), a demo call each month, and a link from the proof page |
| Founding partner | $2,000 / month | A public credit on the proof page and in `GET /v1/identity`, plus the roadmap shaped around their use case inside the privacy rules |

Nothing here sells a user's data. There is no ad slot, no tracking pixel and no
third-party file SDK in the page. Privacy rules in `AGENTS.md` do not bend for a
sponsor.

## What is not for sale

- No user text, no camera frame, no microphone audio.
- No badge that says a capability works when it does not. The ledger would fail its
  own test.
- No claim on the identity card that a command cannot prove.

## How to say yes

Open the proof page, run two commands, then write to the address on the GitHub
profile of `sourabh7300`. A short call is enough: the ask is a monthly budget, and
in return the sponsor sees the same numbers everyone else sees.

- GitHub Sponsors: <https://github.com/sponsors/sourabh7300>
- Email: <aashoksingh577@gmail.com> (subject: `AURA sponsorship`)
- In the app: **Settings → Support AURA** has the same link and names every backer
  once they agree. `.github/FUNDING.yml` puts GitHub's Sponsor button on the repo.
- Add a backer in `pages-block.html` (`SPONSORS`) and in **Backers** below, then publish.

## Backers

No backers yet. The first name goes here and in the app.

## GitHub Sponsors profile — setup checklist

GitHub's mail of 16 Dec 2026 says the account is in GitHub Sponsors and only the
profile setup is left. Link: <https://github.com/sponsors/sourabh7300/signup>
Until the profile is published, `github.com/sponsors/sourabh7300` redirects to the
gitHub profile. The bank, tax and identity data are entered in GitHub/Stripe only.
Never put them in this repo or in chat.

Steps on GitHub (owner login):

1. Enable two-factor authentication on the `sourabh7300` account.
2. Open the signup link and fill the contact email `aashoksingh577@gmail.com`.
3. Paste the profile text and tiers from the block below.
4. Connect the payout bank account through Stripe Connect (individual, India).
   The name and country of the bank account must match the profile.
5. Submit the W-8BEN tax form. For India, the foreign tax ID is the PAN.
6. Publish the profile, then check that <https://github.com/sponsors/sourabh7300>
   opens the sponsors page and not the profile.

### Ready to paste — short bio

Open-source maintainer of AURA, a voice-first multimodal assistant that answers in
your own language and script. Built by one developer in India, no ads, no trackers.

### Ready to paste — intro

AURA is a voice-first, multimodal assistant. You speak, sign or show a page to the
camera and it answers in your language. Sponsors pay for model keys, hosting and
test devices. Every claim has a public proof page:
<https://aura-live-81185.web.app/proof.html>

What the money buys: a model budget that holds a real load, memory that survives a
restart, a public demo anyone can open with no key, and accessibility work.

No user text, camera frame or audio is ever for sale. No ads and no tracking pixels.

### Ready to paste — tiers (USD)

| Tier | Monthly | Description |
|---|---|---|
| Supporter | $5 | Name in the Backers list once you agree |
| Backer | $100 | Name plus a monthly one-page report: uptime, score, what shipped |
| Partner | $500 | A named capability lane, a monthly demo call, a link on the proof page |
| Founding partner | $2,000 | Public credit on the proof page and in `GET /v1/identity`, roadmap shaped around your use case |

One-time: any amount, same as Supporter.

### The money facts (GitHub docs, checked Dec 2026)

- India is a supported region for receiving GitHub Sponsors payouts.
- Personal-account sponsorships have no GitHub fee: 100% goes to the developer.
  Organization sponsorships pay up to 6% (3% card + 3% GitHub).
- Payouts go through Stripe Connect to the bank account on file.
- First payout arrives about 60 days after the first sponsorship starts, then
  monthly (Stripe Connect payouts on the 22nd, dates vary by country).
- With zero sponsors the balance is $0. Sponsorship is not a salary.
- The owner pays local income tax on the amount received; GitHub issues no tax
  form to non-U.S. developers.
