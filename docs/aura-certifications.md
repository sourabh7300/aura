# AURA — certificates, badges and trust checks

This page lists what AURA can show honestly today, what runs automatically, and
what the owner must submit by hand. Rule: never add a badge for something that is
not earned, and always link the badge to the page that proves it.

## What AURA can show today

| Badge / proof | Status | Where it comes from |
|---|---|---|
| MIT License | Earned (18 Dec 2026) | [LICENSE](../LICENSE); badge links to `LICENSE` |
| Microsoft Store listing | Live | [AURA Assistant](https://apps.microsoft.com/detail/9MTCTX1DBQ4H) |
| GitHub Release `v1.0` | Live (23 Dec 2026) | <https://github.com/sourabh7300/aura/releases/tag/v1.0> |
| CI — demo verified | Live workflow, real status badge | `.github/workflows/ci.yml`; badge shows the last run on `main` |
| OpenSSF Scorecard | Automatic after the next push to `main` | `.github/workflows/scorecard.yml`; results at <https://scorecard.dev/viewer/?uri=github.com/sourabh7300/aura> |
| Live demo + proof page | Live | <https://sourabh7300.github.io/aura/aura.html> and <https://aura-live-81185.web.app/proof.html> |
| OpenSSF Best Practices Badge (Baseline or Passing) | **Not earned yet — owner action** | Free self-certification at <https://bestpractices.dev/en> |

## 1. OpenSSF Scorecard — automatic, no form

Added on 27 Dec 2026 as `.github/workflows/scorecard.yml`, copied from the
official public-repository example of `ossf/scorecard-action` v2.6.0.

- Runs on every push to `main`, on branch-protection changes, and weekly.
- Publishes signed results to `api.scorecard.dev` and uploads SARIF to the repo's
  **Security → Code scanning alerts**.
- The README badge updates by itself after the first successful run:

  `[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/sourabh7300/aura/badge)](https://scorecard.dev/viewer/?uri=github.com/sourabh7300/aura)`

What the score measures honestly: licence, security policy, CI tests, pinned
dependencies, token permissions, dangerous workflow patterns, maintenance, and more.
Some checks depend on owner settings (branch protection, code review, signed
releases). Do not promise a particular score before the run.

Check after push:

```bash
curl -s https://api.scorecard.dev/projects/github.com/sourabh7300/aura | head -40
```

First run (27 Dec 2026, commit `767485a`): **score 4.3 / 10**. After adding
Dependabot and job-scoped read/write workflow permissions (commit `5919aa1`), the
next run scored **6.0 / 10** (27 Dec 2026, 15:58 UTC). Current top marks: License 10,
Security-Policy 10, Dangerous-Workflow 10, Maintained 10, Token-Permissions 10,
Dependency-Update-Tool 10, Binary-Artifacts 9, Pinned-Dependencies 8. Still low or
zero: Branch-Protection, Code-Review, SAST, Fuzzing, Vulnerabilities, Contributors,
CI-Tests (inconclusive) and CII-Best-Practices. Owner-side items that can raise it
further: branch protection, signed releases, the OpenSSF Best Practices badge.
Some checks stay low for a solo early project; report them honestly.

## 2. OpenSSF Best Practices Badge — owner submits once (about 10 minutes)

Official page: <https://bestpractices.dev/en>. It is free. Log in with the owner's
GitHub account, click **Add New Project**, enter:

- Repository URL: `https://github.com/sourabh7300/aura`
- Home page URL: `https://sourabh7300.github.io/aura/aura.html`
- Series: start with **Baseline** (short, security MUSTs). The **Passing** series
  can be submitted after that with the same evidence.

The answers below are already true in the repo. Paste the file paths and links
when the form asks for evidence:

| Form topic | Answer / evidence |
|---|---|
| What the software does | `README.md` intro + live demo link |
| How to get it and give feedback | `README.md` "Try it now"; GitHub Issues |
| How to contribute | `CONTRIBUTING.md` (fork, branch, PR, tests) |
| Code of conduct | `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1) |
| Security policy and private report | `SECURITY.md`; email reply within 72 hours |
| Licence | `LICENSE` (MIT) |
| Public repository | `https://github.com/sourabh7300/aura` |
| Tests | `node verify.js` (138 checks); CI workflow `.github/workflows/ci.yml` |
| Build steps | `CONTRIBUTING.md` build block (`tools/splice-pages.js`, `tools/inject.js`, `syntax-check.js`, `sync-standalone.js`) |
| Release notes | `docs/aura-v1.0-release-notes.md`; GitHub tag `v1.0` |
| Known limits | `README.md` and `docs/aura-v1.0-release-notes.md` limits section |
| Maintainer | Sourabh Singh, single maintainer (say this honestly) |

Notes before submitting:

- **Gold** needs a bus factor of 2 or more and two significant unassociated
  contributors. AURA has one maintainer today, so do not apply for Gold yet.
- Answer every MUST and SHOULD truthfully. "Unmet with justification" is allowed
  for SHOULD items; never tick "met" when the evidence is not there.
- After the badge is awarded, copy its official badge image/link from the project
  page and add it to the README badge row and this table. Do not hotlink a guessed
  badge URL before it exists.

## 3. Repo files added for these checks

| File | Why |
|---|---|
| `.github/workflows/scorecard.yml` | OpenSSF Scorecard run + public badge |
| `.github/dependabot.yml` | Keeps the Scorecard dependency check; update PRs are paused (`open-pull-requests-limit: 0`) so Dependabot sends no mail — bumps are done by hand |
| `CONTRIBUTING.md` | Contribution process, local build, test and PR rules |
| `CODE_OF_CONDUCT.md` | Contributor Covenant 2.1, private reporting contact |
| `docs/aura-certifications.md` | This page: what is earned, automatic, or pending |

## 4. Owner-only GitHub settings (reach + trust)

These need the owner's GitHub login:

1. Repo **Settings → Social preview**: upload `og-image.png`.
2. Confirm **Description**, **Website** and **Topics** (list in
   `docs/aura-reach-plan.md`).
3. **Security → Code scanning**: check the Scorecard run appears after the push.
4. **Settings → Branches**: enable protection on `main` when ready (required
   review is optional while the project has one maintainer).
5. Pin the AURA repo on the owner's GitHub profile.
6. Submit the Best Practices badge above and paste its official badge into README.

## What not to claim

- No "certified secure" or "audited" badge from any lab.
- No OpenSSF Best Practices badge until the official project page shows it.
- No user numbers, revenue or partnerships that are not public and true.
