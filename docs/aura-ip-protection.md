# AURA — intellectual property and anti-copy guide

Started 18 Dec 2026. This is a practical protection plan, not legal advice. For a
trademark filing or a real dispute, use a qualified Indian IP lawyer.

## First, the honest rule about MIT

AURA's core is MIT licensed. MIT lets anyone use, change, sell and redistribute
the **code**, including in a company, as long as they keep the copyright notice
and licence text. So a company using MIT code is not "stealing" it — it is
following the licence. Do not threaten people for using the MIT code.

What is still protected or controllable:

1. **Licence compliance:** a copy must keep the copyright notice and MIT text.
   Removing it is a licence violation; report it calmly with the evidence.
2. **Brand:** the name **AURA**, the burst mark and the visual identity are
   trademarks/brand assets. MIT does not give permission to use them as a
   company's own product name or to imply endorsement.
3. **Visual identity and trade dress:** the orb, palette, icon, layout and
   copy can be protected as original art/design. Someone copying the whole look
   to pass off a clone is a different issue from using the code.
4. **Private backend:** hosted keys, quota, account data and private server
   configuration are not published. Never put keys or private configuration in
   the public repo.
5. **Future releases:** released MIT versions stay MIT. Future major versions
   can use a different OSI licence or dual licence if the owner wants stronger
   sharing rules (for example AGPL) — take legal advice first and announce it
   clearly. Do not change the licence retroactively.

## What is in place now

- `LICENSE` — MIT for the core.
- `TRADEMARK.md` — AURA name, mark and brand rule; forks must use their own name.
- `NOTICE` — attribution and ownership summary.
- `provenance.html` — public provenance and build story.
- Git history + releases — dated evidence of who wrote what and when.
- `docs/aura-brand.md` — colours, logo files and visual rules.

## Checklist for the owner

### This week

- [ ] Read `TRADEMARK.md` and keep the AURA name + burst mark on every public
      page and release.
- [ ] Add the copyright line `Copyright (c) 2026 Sourabh Singh` to any new public
      page or README section.
- [ ] Save a dated screenshot of the live app, proof page and Microsoft Store
      listing in a private archive (not required in git).
- [ ] Keep `aura-backend/.env` and all API keys private; rotate any key that ever
      appears in a screenshot, chat or commit.

### This month

- [ ] Run a free trademark search for "AURA" in India (Class 9 software/Class 42
      SaaS) on the IP India portal and note similar marks. "AURA" is a common
      word, so a distinctive logo + word combination matters.
- [ ] Decide whether to file a trademark application (TM-A) for the word mark
      and/or the burst logo. Budget for a lawyer or agent; keep the filing
      receipt.
- [ ] Keep a simple evidence folder: first commit, first release, Store listing,
      design files and dated screenshots.
- [ ] Register copyright for the logo/artwork if commercial value grows (optional
      in India, but useful as proof).

### Ongoing monitoring (15 minutes a week)

- [ ] GitHub search for "AURA — Adaptive Universal Reasoning Assistant" and
      forks that remove the licence or use the AURA name/logo as their own.
- [ ] Check Microsoft Store / Google Play / Chrome Web Store for clone listings
      using the AURA name or icon.
- [ ] Google search `"AURA" "Sourabh Singh"`, `"AURA assistant" clone`, and the
      exact tagline.
- [ ] For a licence violation: save URL, date, screenshot, and the missing
      notice; send a polite first message with the MIT text and a request to fix.
      Escalate with a platform report only if they refuse.
- [ ] For brand misuse or impersonation: use the platform's trademark/impersonation
      form, attach the trademark/brand evidence, and ask for removal.
- [ ] Never harass users or small forks. Protect the brand and the private
      backend; do not fight every reuse of MIT code.

## How to reply to a copy

Short, factual, no anger:

> Hi, I am the maintainer of AURA. The code is MIT licensed, so you are welcome
> to use it under the MIT terms. Please keep the copyright notice and licence
> text, and please do not use the AURA name or logo as your own product name or
> suggest that your product is endorsed by AURA. If you are redistributing the
> app, use your own name and branding. Thank you.

If a company copies the **visual design** or claims **partnership** without
permission, say clearly that AURA has no partnership with them and point to the
public proof page / repo as the only official source.

## What not to do

- Do not claim "all rights reserved" over MIT-licensed code.
- Do not add false DMCA reports or threats.
- Do not publish someone's private data while reporting a clone.
- Do not put legal claims on the proof page that a lawyer or a receipt cannot
  support.
