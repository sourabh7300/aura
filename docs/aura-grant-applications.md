# AURA — grant application answers

Prepared on 18 Dec 2026. Updated on 23 Dec 2026 with the exact FOSS United web
form fields and the public milestone plan in `funding.json`. The core is now
**MIT licensed** (OSI-approved), so AURA meets the open-source licence
requirement of FOSS United Project Grants and the Neon Open Source Program.
Fill the official forms with the answers below; do not submit exact numbers or
claims that you cannot prove today.

## Shared facts sheet (use in both forms)

| Field | Answer |
|---|---|
| Project name | AURA — Adaptive Universal Reasoning Assistant |
| One-line pitch | A free, privacy-first desktop assistant that works in English and Hinglish, runs an offline study/work workbench, and controls a Windows PC by voice and from a phone on the same Wi-Fi. |
| Maintainer | Sourabh Singh, sole developer |
| Location | Jaipur, Rajasthan, India |
| Background | B.Tech CSE (AI, DevOps & Cloud Automation), JECRC University |
| Email | aashoksingh577@gmail.com |
| GitHub | https://github.com/sourabh7300 |
| Repository | https://github.com/sourabh7300/aura |
| Live demo | https://sourabh7300.github.io/aura/aura.html |
| Landing page | https://sourabh7300.github.io/aura/ |
| Proof page | https://aura-live-81185.web.app/proof.html |
| Backend | https://aura-backend-jomj.onrender.com |
| Microsoft Store | https://apps.microsoft.com/detail/9MTCTX1DBQ4H |
| GitHub Sponsors | https://github.com/sponsors/sourabh7300 (live) |
| Licence | MIT (SPDX: MIT), full text in `LICENSE` |
| Platform | Web (PWA), Windows desktop agent (Python), Android via Capacitor, Anna app |
| Tech | Plain HTML/CSS/JS front end; Node.js/Express backend; Python voice and desktop agent; Firebase Auth and Hosting; Render; Groq/Mistral/Gemini model APIs |
| Current honest numbers | 122 automated checks passing; 64 desktop-agent checks passing; 1 live Microsoft Store listing; 1 GitHub star (new project, Dec 2026) |
| Funding so far | Self-funded, no grants or investors |
| What money buys | Maintainer time, model API keys, hosting, test devices, code-signing certificate, documentation and accessibility work |

Important: the project is new. Say "early-stage, proof-first project" and point
to the live demo and checks. Do not claim user counts, downloads or revenue
that do not exist.

## 1. FOSS United Project Grant

Apply: <https://fossunited.org/grants/projects/apply> (or
<https://fossunited.org/grants/apply/new>) · Questions:
**grants@fossunited.org** · Programme page: <https://fossunited.org/grants>

FOSS United Project Grants are non-thematic and have funded individual
contributors, developer tools and consumer apps. Recent grants shown on the
site range from about ₹1,05,000 to ₹8,00,000, so this is a fit for a
milestone-based ask.

### Recommended ask

**₹3,00,000 for 6 months**, paid against three milestones. If the committee
prefers a smaller first grant, offer **₹1,50,000 for 3 months** covering
milestones 1 and 2 only.

**Manifest ready (updated 23 Dec 2026):** `funding.json` at the repo root (raw:
<https://raw.githubusercontent.com/sourabh7300/aura/main/funding.json>) carries
the active plan `fossunited-project-grant-6m`: INR 3,00,000 one-time for six
months with three public milestones (deliverables and proof for each), the
budget below, quarterly tranches as per the FOSS United thesis, and community
engagement. Provenance URLs live in `.well-known/funding-manifest-urls`.
Kratika Tekwani confirmed on 22 Dec that an individual without a registered
entity can apply; the reply is sent. The manifest is mirrored to
<https://sourabh7300.github.io/aura/funding.json>.

### Official web form — exact fields to submit

The FOSS United grant form at <https://fossunited.org/grants/apply/new> has only
two fields. All project detail and milestones come from `funding.json`, which
the FOSS United grants directory reads and updates weekly.

| Form field | What to enter |
|---|---|
| Contact Email | `aashoksingh577@gmail.com` |
| funding.json manifest URL (raw link) | `https://raw.githubusercontent.com/sourabh7300/aura/main/funding.json` |

Before pressing Submit:

1. Open the raw manifest URL in a browser and confirm it loads the latest
   `funding.json` with the three milestones in the `fossunited-project-grant-6m`
   plan description (commit `main`).
2. Confirm the contact email is the one you check daily.
3. Submit the form once. On success the page shows "Thanks for submitting your
   funding.json!" and redirects to <https://fossunited.org/grants/directory>.
4. Save the confirmation screenshot/date in the tracker below and in
   `docs/aura-sponsor-outreach.md`.
5. Check the directory after the weekly refresh and email `grants@fossunited.org`
   only if the listing does not appear after 7 days.

Do not put bank, PAN or login details in the manifest or the form. Bank details
are shared only after a grant is approved and the grant team asks for them.

### Answers for reviewer follow-up, email or interview

The form itself has no long-answer boxes. Keep these answers ready for reviewer
emails, calls or a follow-up request.

**Project title**
AURA — an open-source, voice-first desktop assistant for English and Hinglish
users.

**Which category best fits?**
Developer tool / consumer app (FOSS). If the form has only a free-text field:
"Open-source desktop assistant and accessibility/study workspace for Indian
language users."

**Tell us about your project (short description)**
AURA is a free desktop assistant built for people who use English and Hinglish
every day. It has an offline workbench (notes, tasks, flashcards, focus timer,
calculator, unit converter, CSV/XLSX table reader with sorting, filtering and
CSV export), a privacy-first chat with file reading and live web lookup, and a
Windows desktop agent that actually controls the PC by voice — opening installed
apps, volume, windows, typing, screenshots, files, confirmed power actions,
reminders, plus phone control over the same Wi-Fi. It runs as a web app/PWA,
a Microsoft Store app and an Anna app.

**What problem does it solve?**
Most assistants assume English, a fast connection and a paid subscription. They
also stop at "here is an answer" instead of doing the work on the machine.
Students and small-business users in India often need Hinglish input, offline
tools for spreadsheets and revision, and real desktop actions without sending
their files to a third-party bucket. AURA keeps file parsing and spreadsheet
work on the device, has no ads and sells no user data.

**What is already working (with proof)?**
- Live demo: https://sourabh7300.github.io/aura/aura.html
- Proof page: https://aura-live-81185.web.app/proof.html
- `node verify.js` — 122 checks pass, covering syntax, backend security, data
  lane, offline mode, voice, PWA, privacy and UI shell.
- `node tools/desktop-agent-check.js` — 64 checks pass for the desktop bridge,
  allowlist, voice command parser, reminder jobs and phone remote.
- Live backend: https://aura-backend-jomj.onrender.com/health and
  `/v1/scorecard`.
- Microsoft Store listing: https://apps.microsoft.com/detail/9MTCTX1DBQ4H

**Why FOSS / public benefit?**
The core is MIT licensed, so students, colleges and small developers can read,
run, modify and self-host it. Offline tools and spreadsheet parsing work without
an account or API key. The voice-first Hinglish lane gives non-English-first
users a lower barrier to using AI on their own laptop. Working in the open also
lets other Indian student developers reuse the backend security patterns
(origin gate, key proxy, encrypted tokens) in their own projects.

**What will you build with the grant? (public milestones)**

These milestones are published in the `funding.json` plan description so the
FOSS United directory and reviewers can read them without this file.

| # | Timeline | Deliverables | Proof of completion |
|---|---|---|---|
| 1 | Months 1–2 | Open-source contributor readiness and release `v1.0`: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue/PR templates, `ARCHITECTURE.md`, local setup guide for the web front end, Node.js backend and Python Windows desktop agent; remove any remaining proprietary wording; tag release `v1.0` | Public files in the repository; clean-machine setup steps checked; `node verify.js` passes; GitHub release `v1.0` with notes |
| 2 | Months 3–4 | Persistent owner-scoped memory that survives a restart with one-click purge and automated privacy tests; accessibility pass: keyboard navigation, screen-reader labels, Hinglish/Hindi voice polish; publish an accessibility checklist and a short demo video | New automated memory and privacy checks in `node verify.js`; public accessibility checklist; demo video showing memory survives a restart and purge deletes it; release notes |
| 3 | Months 5–6 | Signed Windows installer with auto-update for AURA Desktop (no Python or terminal needed by end users); public no-key demo with rate limits and abuse protection; contributor onboarding with good-first issues and one community session or forum update; release `v1.1` | Signed installer download and release notes; public demo URL; merged community issues; public forum post or session recording; release `v1.1` and a public final report |

Community engagement: at least one public update every quarter (forum post,
demo session or blog) and monthly factual progress notes with test and release
evidence.

**Budget (total ₹3,00,000 for 6 months)**

| Head | Amount (INR) | Notes |
|---|---:|---|
| Maintainer stipend | 1,50,000 | ₹25,000/month × 6 months, part-time student maintainer |
| Model/API credits and testing | 40,000 | Groq/Mistral/Gemini keys for development, demo and automated checks |
| Cloud hosting | 30,000 | Render backend + Firebase Hosting + domain |
| Test devices and accessibility hardware | 40,000 | Android phone/tablet, microphone, camera for voice and sign-language testing |
| Windows code-signing certificate and Store | 20,000 | Signing certificate for the desktop installer |
| Documentation, design and community | 20,000 | Diagrams, demo video, contributor session, documentation polish |
| **Total** | **3,00,000** | Quarterly tranches as per FOSS United's tranche policy (1–3L); milestones reviewed at each check-in. If FOSS United asks for a milestone split, propose 25% start / 40% after M1+M2 / 35% after M3 |

If the committee asks for a smaller scope: **₹1,50,000 for 3 months** —
maintainer stipend ₹75,000, model credits ₹25,000, hosting ₹15,000, test
devices ₹25,000, documentation ₹10,000 — covering milestones 1 and 2.

**Who is working on it?**
Sole developer: Sourabh Singh, B.Tech CSE (AI, DevOps & Cloud Automation)
student at JECRC University, Jaipur. I designed, built and maintain the front
end, Node.js backend, Python voice/desktop agent, test suites and store builds.
I can share the commit history and do a live demo for the review team.

**Have you received other funding or grants?**
No. AURA is self-funded so far. GitHub Sponsors is live but currently has no
sponsors.

**Licence and original work**
MIT License (OSI-approved). The code is original work by Sourabh Singh and
third-party dependencies keep their own compatible open-source licences
(MIT, Apache-2.0 and similar).

**Sustainability**
AURA has no ads and does not sell data. Funding will cover the maintainer and
infrastructure; GitHub Sponsors and future support services can sustain it
after the grant. Deliverables are released under MIT so the community keeps
everything even if the maintainer stops.

**Risks and mitigation**
- Model API prices or key expiry: keep an offline workbench and fallback
  providers; budget includes credits.
- Student time: part-time scope with clear monthly milestones and public
  progress notes.
- Accessibility hardware testing: budget includes a test device; if a feature
  is not ready by the milestone, it moves to a later milestone and is reported
  honestly.

### Short email if you want to ask before submitting

To: grants@fossunited.org
Subject: Project Grant application — AURA, voice-first desktop assistant (India)

> Hello FOSS United team,
>
> I am Sourabh Singh, a B.Tech CSE student at JECRC University, Jaipur. I built
> AURA, an MIT-licensed desktop assistant with an offline workbench and a
> Windows voice agent that controls the PC and works from the phone on Wi-Fi.
>
> Live demo: https://sourabh7300.github.io/aura/aura.html
> Repo: https://github.com/sourabh7300/aura
> Proof page: https://aura-live-81185.web.app/proof.html
>
> I am applying to the Project Grant with a six-month, ₹3,00,000 milestone plan
> (open-source docs, persistent memory and accessibility, signed Windows
> installer and a public no-key demo). Could you confirm that an individual
> student maintainer in India can apply through the Project Grant form, and
> whether you prefer milestone-based budgets in any specific format?
>
> Thank you,
> Sourabh Singh
> https://github.com/sourabh7300

## 2. Neon Open Source Program

Apply: <https://neon.com/programs/open-source#openSource-form> · Program page:
<https://neon.com/programs/open-source>

The form asks for the project website and GitHub repository. Review happens by
email. Eligibility: public OSI-approved licence, active development, active
GitHub Sponsors profile. You do **not** need to use Neon or Postgres. If you
want Neon platform credits, sign up for a free Neon account first and keep the
organisation ID ready. You may be asked to show the Neon logo with a link to
neon.com in one place and label it "Sponsored by Neon" only after approval.

### Form answers

**Project website**
https://sourabh7300.github.io/aura/

**GitHub repository**
https://github.com/sourabh7300/aura

**Project description (if there is a text box)**
AURA is an MIT-licensed, voice-first desktop assistant for English and Hinglish
users. It combines an offline study/work workbench (notes, tasks, flashcards,
focus timer, CSV/XLSX table reader) with a privacy-first AI workspace and a
Windows desktop agent that controls the PC by voice and from a phone on the
same Wi-Fi. It runs on the web/PWA, Windows (Microsoft Store and Python agent)
and as an Anna app.

**Licence**
MIT (OSI-approved), see `LICENSE` in the repository.

**Active development**
Yes. The project has public commit history through December 2026, 118 automated
checks passing, 64 desktop-agent checks, live deployments on GitHub Pages,
Firebase Hosting and Render, and a Microsoft Store listing.

**GitHub Sponsors**
Active: https://github.com/sponsors/sourabh7300

**Why does AURA fit the Neon Open Source Program?**
AURA is an early-stage open-source consumer and developer tool built in India
for Hinglish and English users. It is MIT licensed, self-hostable, has no ads
and sells no data. It is unique in combining offline spreadsheet/study tools
with real Windows desktop automation and a phone remote. The project is new,
so its community is small today; support would go to maintaining the open
source project, improving documentation and running a no-key public demo.

**What would the sponsorship and credits be used for?**
- Monthly sponsorship supports maintainer time for open-source maintenance,
  tests and releases.
- Neon platform credits would be used to add optional multi-device sync for
  AURA notes, tasks, flashcards and settings, with account-scoped deletion and
  a self-hosted option. AURA currently uses Firebase; Neon would be an
  additional self-hostable backend for contributors and users who do not want
  a hosted service. The core product does not require an account.
- AI Gateway credits would be used for development and automated testing of
  model fallback across providers.

**Neon organisation ID**
`<add your Neon org ID after creating a free account, or write "will create
after approval">`

**Neon logo commitment**
If approved, I will add "Sponsored by Neon" with a link to https://neon.com in
the README's sponsor section for the full six-month term.

**Anything else we should know?**
Sole maintainer: Sourabh Singh, B.Tech CSE student at JECRC University, Jaipur,
India. I am happy to answer questions by email or do a live demo.

### Neon follow-up email (after form, or if there is an email thread)

Subject: Neon Open Source Program — AURA (MIT, GitHub Sponsors active)

> Hello Neon team,
>
> I just submitted AURA to the Neon Open Source Program.
>
> Repo: https://github.com/sourabh7300/aura
> Website: https://sourabh7300.github.io/aura/
> Licence: MIT
> GitHub Sponsors: https://github.com/sponsors/sourabh7300 (active)
>
> AURA is a voice-first desktop assistant for English and Hinglish with an
> offline workbench and a Windows agent that controls the PC by voice and from
> a phone on Wi-Fi. It is new and actively developed: 122 automated checks
> pass, with live builds on GitHub Pages, Firebase and Render.
>
> If approved, I would add "Sponsored by Neon" with a link to neon.com in the
> README sponsor section for the full term, and use Neon credits for an
> optional self-hostable sync backend and AI Gateway credits for model-fallback
> testing. Happy to share anything else you need.
>
> Thank you,
> Sourabh Singh

## 3. After submitting — checklist

1. Submit both forms from the owner account. Do not ask anyone else to submit
   on your behalf.
2. Save the confirmation email/screenshot and the date in the tracker below.
3. Update `docs/aura-sponsors.md` and `docs/aura-sponsor-outreach.md` statuses.
4. Add the Neon logo only after approval, in one agreed place, labelled
   "Sponsored by Neon".
5. If a grant is approved, keep milestone reports public and factual (checks,
   release tag, demo link). Never report a milestone before it is merged and
   verified.
6. If either application is rejected, reply politely and ask what would make
   the next application stronger; reapply after 6 months (Neon) or when a
   milestone is shipped (FOSS United).

## 4. Submission tracker

| Date | Programme | Ask | Status | Confirmation / notes |
|---|---|---|---|---|
| 22 Dec 2026 | FOSS United Project Grant | ₹3,00,000 / 6 months | Kratika Tekwani confirmed an individual without a registered entity can apply; reply sent | Gmail thread `1a28931d944f59e5` |
| 23 Dec 2026 | FOSS United Project Grant | ₹3,00,000 / 6 months | Public milestones and budget updated in `funding.json`; form has only two fields (contact email + raw manifest URL); ready for owner to submit | Manifest: https://raw.githubusercontent.com/sourabh7300/aura/main/funding.json; form: https://fossunited.org/grants/apply/new |
| | Neon Open Source Program | Sponsorship + credits / 6 months | To submit | https://neon.com/programs/open-source#openSource-form |
