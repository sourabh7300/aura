# Contributing to AURA

Thanks for helping. AURA is a small, early-stage open-source project (MIT). Clear
bug reports, docs fixes and small, tested changes are welcome.

## Good first contributions

- Report a bug with exact steps, what you saw and what you expected.
- Improve docs or spelling.
- Share feedback on a study tool or voice feature.
- Fix a failing check or add a test for a real bug.

For a large feature, open an issue first so we can agree on the scope.

## Issues

Use GitHub Issues: <https://github.com/sourabh7300/aura/issues>. Include:

- What you did (steps to repeat).
- What happened and what you expected.
- Browser, phone or OS version.
- A screenshot if it helps. Never paste API keys, tokens or private data.

## Pull requests

1. Fork the repo and make a branch from `main`.
2. Keep one pull request focused on one change.
3. Edit the source file, not a generated copy:
   - the desktop app is built from `hook.html` (and `pages-block.html`), never edit
     the generated block in `aura.html` by hand;
   - the phone app lives in `mobile.html`.
4. Run the checks that cover your change:

   ```bash
   node tools/splice-pages.js       # if you changed pages-block.html
   node tools/inject.js             # rebuilds aura.html from hook.html
   node syntax-check.js
   node sync-standalone.js
   node mobile.test.js              # if you changed mobile.html
   node verify.js                   # full gate: 138 checks (about 2.5 minutes)
   ```

5. If you changed `mobile.html`, also run:

   ```bash
   node tools/build-mobile.js
   npx cap sync android
   npx cap sync ios
   ```

6. Write a short commit message that says why. In the pull request, say what you
   tested and what you could not test.

## Rules

- No API keys, tokens, passwords, bank details or private data in code, commits or
  issues. AURA's hosted keys stay on the server.
- Do not claim a feature works when it does not. If something is experimental or
  platform-only, say so.
- Keep the tone clear and polite. No ads, no tracking and no sale of user data.
- MIT licence: by contributing, you agree your change is released under the same
  MIT licence.

## Security

Do not open a public issue for a live vulnerability. Follow
[SECURITY.md](SECURITY.md) instead.

## Questions

Open an issue with the `question` label, or email the maintainer at
<mailto:aashoksingh577@gmail.com>.
