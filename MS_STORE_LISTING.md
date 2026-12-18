# AURA — Microsoft Store listing, ready to paste

> **Next Store package update (after 18 Dec 2026 web build):** the live web app at
> https://sourabh7300.github.io/aura/aura.html already has the Workbench dashboard,
> offline tools, Social Radar, improved voice sheet and chat follow-up chips. The
> Store package still needs a new `.msixbundle` built with PWABuilder (use the same
> Partner Center identity) and uploaded in Partner Center; the Store does not update
> itself from GitHub Pages. Suggested "What's new" line:
> "New offline Workbench: notes, tasks, flashcards, focus timer, calculator, converter,
> table reader and Social Radar; clearer voice panel with quick commands; chat now
> offers follow-up questions after every answer."

**Status: live.** Listed as **AURA Assistant**, Store ID `9MTCTX1DBQ4H` —
`https://apps.microsoft.com/detail/9MTCTX1DBQ4H`. Package v1.0.1.0. This file stays as
the record of the listing text; a new package version needs the same text plus an
updated "What's new in this version" line.

Fee: **free**. Microsoft removed the individual registration fee. The page says
"no registration fees for either account type" and "the $19 registration fee is
waived in the new flow". Start at `https://storedeveloper.microsoft.com/` — that is
the only entry point that shows the free flow. Partner Center, Visual Studio or an
old bookmark can still show the old fee screen.

Two things only the owner can do: the account (ID + selfie check) and the upload.
Everything else is in this file.

---

## 1. What to open, in order

| Step | Where | What |
|---|---|---|
| 1 | `https://storedeveloper.microsoft.com/` | "Get started for free" → **Individual developer** |
| 2 | same page | Sign in with a Microsoft account (Outlook/Hotmail — a Gmail address does not work) |
| 3 | same page | Government ID photo + selfie, then profile details. No fee. |
| 4 | `https://partner.microsoft.com/dashboard` | Apps and games → New product → **MSIX or PWA app** → reserve the name `AURA Assistant` → open **Product identity** |
| 5 | `https://www.pwabuilder.com/` | Enter `https://sourabh7300.github.io/aura/` → Package for Stores → Windows → Store package. Use the three values from step 4. |
| 5b | Partner Center | Upload the `.msixbundle` from the zip |
| 6 | Partner Center listing forms | Paste the text from section 3 below |
| 7 | Partner Center | Submit for certification. Review usually takes 1–3 working days. |

The zip from PWABuilder holds `AURA.msixbundle` (upload this), `AURA.classic.appx`,
the icon set, and a `PWA` folder. Do not rename the bundle.

**Order matters.** Reserve the name in Partner Center first, then build the package.
The bundle must carry the identity of the reserved product, or the upload fails with
"package identity does not match". Copy these three values from the Partner Center
**Product identity** page (`App management → Product identity`):

| Partner Center field | PWABuilder field | Example |
|---|---|---|
| Package/Identity/Name | Package ID | `1234ABCD.SourabhSingh.AURA` |
| Package/Identity/Publisher | Publisher CN (advanced) | `CN=1A2B3C4D-...` |
| Package/Properties/PublisherDisplayName | Publisher display name | `Sourabh Singh` |

Version: `1.0.0.0` for the first upload. Every later upload needs a higher number.

### Reserved identity — filled in (13 Dec 2026)

| Partner Center field | Value |
|---|---|
| Product name | `AURA Assistant` |
| Package/Identity/Name | `AURABySourabhSingh.AURAAssistant` |
| Package/Identity/Publisher | `CN=8D3D44C6-166D-490C-BBCE-8F2FFC5C78E8` |
| Package/Properties/PublisherDisplayName | `AURA by Sourabh Singh` |
| Store ID | `9MTCTX1DBQ4H` |
| Store link | `https://apps.microsoft.com/detail/9MTCTX1DBQ4H` |

The PWABuilder Windows form has these boxes: **Package ID**, **Publisher ID**,
**Publisher display name**, **App name**, **App version**, **Classic app version**.
App name must be the reserved name `AURA Assistant`, or the upload is rejected with
"manifest uses a display name that you have not reserved".

---

## 2. Files to upload

| Store field | File | Note |
|---|---|---|
| Package | `AURA.msixbundle` | from the PWABuilder zip |
| Store logo (1:1) | `assets/icons/icon-512.png` | 512×512, already in the repo |
| Screenshot 1 | `screenshots/aura-next-home.png` | 1440×900 — meets the 1366×768 minimum |
| Screenshot 2 | `screenshots/study-poll-phone.png` | 1600×900 — study poll card |
| Screenshot 3 | `screenshots/aura-settings-integrations.png` | 1280×900 |
| Screenshot 4 | `screenshots/study-live-explain.jpg` | 1180×1000 — step-by-step answer |

Microsoft wants at least one screenshot of 1366×768 or larger. `aura-next-home.png`
and `study-poll-phone.png` both pass. Use PNG, not JPG, where you have a choice.

---

## 3. Listing text — copy these blocks

**App name** (reserved in Partner Center on 13 Dec 2026; it must match the bundle)

```
AURA Assistant
```

`AURA` alone was already taken, so the reserved product name is `AURA Assistant`.
The app keeps the name AURA inside the app; the Store label is `AURA Assistant`.

**Short description** (270 characters max — this one is 168)

```
A free AI assistant for Windows. Ask in English or Hinglish, show it a page with your camera, open a PDF, or turn any topic into a timed quiz with hints and step-by-step answers. No sign-up.
```

**Description**

```
AURA is a free AI assistant that runs as an app on Windows.

Talk to it or type to it, in English or Hinglish.

Ask a question and you get an answer, not a wall of text. Ask it to quiz you — "quiz me on photosynthesis, college level" — and it gives one timed question, one short hint, then the answer as numbered steps. If you miss a step, it asks that step again in a new way. Your weak topics are saved, so the next session starts where you stopped.

More of what it does:

- Voice: speak your question, hear the answer.
- Camera: point it at a page, a diagram or a label and ask about it.
- PDFs: open a document and ask questions about it.
- Search: questions about recent news come back with sources.
- Offline shell: the app opens without a connection after the first visit.

AURA is free and needs no account. It is open source: https://github.com/sourabh7300/aura
```

**What's new in this version**

```
First release. Voice, camera and PDF input, timed study quizzes with hints and step-by-step answers, and offline app shell.
```

**Keywords** (7 max)

```
AI assistant, study quiz, Hinglish, voice assistant, PDF chat, camera, free
```

**Category**

```
Productivity
```

**Privacy policy URL**

```
https://sourabh7300.github.io/aura/privacy-policy.html
```

**Support contact**

```
aashoksingh577@gmail.com
```

**Website**

```
https://sourabh7300.github.io/aura/
```

**Age rating**

3+. No violence, no user-generated public content, no ads, no purchases.

**Pricing**

Free. No in-app purchases.

---

## 4. Forms that ask a question

| Form | Answer |
|---|---|
| Does this product access personal information? | Yes — camera and microphone, only while the user asks for them |
| In-app purchases | No |
| Ads | No |
| Uses a third-party AI service | Yes — answers are generated by Groq and Google Gemini. Say this in the description or the privacy policy. |
| Age rating | 3+ |
| Markets | All, or India + a few big ones to start |

The privacy policy already names Groq and Google. Keep the two matching: the
Data safety answers must not say "no data leaves the device".

---

## 5. After the app is live

1. Open the Store link and install AURA on the same PC. Check launch, camera prompt, quiz.
2. Put the Store link in the README and on the site.
3. Add the Store link to the X and LinkedIn posts before you post them.

## 6. Known limits

- A PWA in the Microsoft Store runs in its own window and keeps its own cache. A new
  `aura.html` reaches it on the next launch, because `sw.js` fetches pages network-first.
- Certification can reject a package if the privacy URL is not reachable in a
  logged-out browser. Check it before you submit.
