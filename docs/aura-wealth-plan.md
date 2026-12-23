# AURA — wealth and revenue plan

Started 18 Dec 2026. One rule: AURA's MIT core stays free and private. Money comes
from sponsors, grants, paid time and paid hosting — never from ads or user data.

## Where AURA stands today (honest baseline)

| Item | Status on 18 Dec 2026 |
|---|---|
| GitHub Sponsors | Live, 0 sponsors |
| FOSS United Project Grant | Kratika confirmed an individual can apply; public milestones ready in `funding.json`; official two-field form pending owner submit |
| Neon Open Source Program | Form not submitted; console signup hit a Cloudflare security check in the browser |
| Company outreach | 10 India-focused emails sent earlier + 7 more sent today (LambdaTest/TestMu AI referral, DeepL, Otter.ai, Mozilla, Automattic, Replit, HackerRank) |
| Credit programs to apply | Sentry, JetBrains, Cloudflare Project Alexandria, GitLab for Open Source, Netlify, Docker |
| Revenue | ₹0 so far; self-funded |
| Live proof | Demo, proof page and backend health are up; 118 local checks and daily audit are green |

Never write a number here that a command or a receipt cannot prove.

## The three money engines

### 1. Grants — non-dilutive, no repayment

- **FOSS United Project Grant:** submit the official form with the two fields in
  `docs/aura-grant-applications.md` (contact email + raw `funding.json` URL).
  Ask: ₹3,00,000 for 6 months with three public milestones in `funding.json`.
  Smaller option if asked: ₹1,50,000 for 3 months.
- **Neon Open Source Program:** finish the account/org ID and submit the form when
  the owner completes the Cloudflare check in the browser. Ask for the 6-month
  GitHub Sponsors term + platform credits.
- **Sentry, JetBrains, Cloudflare, GitLab, Netlify, Docker:** product credits and
  licenses, not cash. They lower the cost of building and running AURA, so apply
  after the cash forms.

### 2. Sponsors — recurring cash

Keep the four live GitHub Sponsors tiers:

| Tier | Price | Who it is for |
|---|---|---|
| Supporter | $5/month | Individuals, students, early believers |
| Backer | $100/month | Small teams and startups |
| Partner | $500/month | Companies that want a named capability lane + monthly demo |
| Founding partner | $2,000/month | A company that wants a public founding credit and a roadmap conversation inside the privacy rules |

Company outreach is not mass email. Send 3–5 personal emails a day, follow up once
after 5–7 days, stop after that. Use `docs/aura-sponsor-outreach.md` and the
one-pager `docs/aura-sponsor-one-pager.md`.

### 3. Paid work and hosted service — revenue without ads

The MIT license lets anyone use the code; charge for **time, delivery and
convenience**, not for permission to read the code.

| Offer | First price to test | What the buyer gets |
|---|---|---|
| AURA setup + training for a college or coaching batch | ₹9,999 one-time | Install, offline workbench walkthrough, voice/desktop demo, one Q&A session |
| Custom desktop workflow | ₹15,000–₹40,000 | A small, agreed automation or integration built on AURA; scope in writing first |
| Priority support | ₹2,500/month | Named contact, setup help, monthly check-in |
| Hosted AURA Pro (later) | To be tested | Paid hosted credits for people who do not want to manage keys; free BYO-key lane stays |

Rules before taking money: write a one-page scope, use a proper invoice, keep
business and personal records separate, and ask a CA about GST/income tax when
revenue starts. Do not promise a feature that is not in the repo. Do not accept
money for ads, user data or fake endorsements.

## 90-day targets (targets, not promises)

| Horizon | Target | Proof |
|---|---|---|
| Days 1–30 | First 3 individual sponsors; FOSS United form submitted; 10 more qualified conversations; 2 credit programs applied | GitHub Sponsors receipts; form confirmation; tracker rows |
| Days 31–60 | First company Backer or Partner conversation; one paid setup/training pilot | Signed sponsor or invoice; written scope |
| Days 61–90 | ₹25,000–₹50,000 collected from sponsors + services; grant decision followed up once; monthly report sent to every Backer+ | Bank/Stripe record; report file |

If a number misses, record the real number. The next plan starts from reality.

## Daily 15-minute growth and health routine

1. **Health:** check the latest `Daily AURA audit` workflow run, `/health`, live
   build and Firebase build. Red line = fix before outreach.
2. **Inbox:** search `in:inbox newer_than:2d (AURA OR sponsor OR partnership OR grant)`.
   Answer every real human reply the same day. Log auto-replies and bounces.
3. **Reach:** send 3–5 personalised company emails, or 3 individual DMs. One
   recipient per email. No mass BCC.
4. **Follow up:** send the one allowed follow-up to leads that are 5–7 days old.
5. **Proof:** post one real update or demo clip on LinkedIn/X/WhatsApp when there
   is something true to show.
6. **Record:** add sent/replied/next date to `docs/aura-sponsor-outreach.md`.

Weekly: run `node verify.js`, update `docs/aura-sponsors.md` and the proof page if a
real number changed, and review the pipeline by stage (sent → replied → call →
yes/no).

## How to portray AURA (premium, proof-first)

- Lead with the demo and the proof page, not adjectives.
- Say what is true: MIT licensed, works offline, voice control for Windows,
  phone remote on Wi-Fi, English + Hinglish, no ads, no data selling.
- Show the product as a calm, private desktop companion: midnight + cyan/violet
  orb, clean screenshots, one clear story per post.
- Keep one visual brand everywhere: logo, orb, colours, tone. This also makes the
  brand easier to protect — see `docs/aura-ip-protection.md` and `TRADEMARK.md`.
- Ask for one clear next step: `$5/month`, `$100/month Backer`, a 10-minute demo,
  or a grant form submission. Never ask for "any help" without a next step.

## Money maths to watch

```
Monthly cash in  = GitHub Sponsors + company sponsors + paid support + hosted Pro
Monthly cash out = model keys + hosting + test devices + signing + payment fees
Runway (months)  = cash saved / (cash out - cash in)
```

Track these five numbers every Friday: emails sent, replies, calls/demos,
sponsors/MRR, grant decisions. Vanity metrics (stars, views) do not pay bills.
