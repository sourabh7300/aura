# AURA — launch posts for the Workbench, voice and chat update

Drafts only. Do not post until the owner reads them.

What this update adds (all shipped in commit `b1adcb3`):

- **Workbench dashboard:** one overview of notes, open tasks, flashcards, focus sessions,
  saved headlines and drafts. Tile tap jumps to the tool. Task progress bar.
  Notes export as `.txt`. CSV tables export. Calculator history can be cleared.
  Completed focus sessions are counted per day on the device.
- **Voice sheet:** Stop state while the mic is live, one-tap example chips
  (`What can you do?`, `Time`, `Open Workbench`, `Notes kholo`), English and Hinglish
  greetings, and voice commands that open Workbench tools (Notes, Calculator, Social Radar).
- **Chat:** follow-up question chips on the newest answer. Welcome starters add
  `Quiz me` and `Social post`.
- **Social tab:** public headlines from Google News RSS and Hacker News, 10-minute
  refresh while active, search, saved headlines, trend words. Turn a headline into a
  LinkedIn post, X thread (each tweet 280 or less), Reel script and caption, WhatsApp
  message or sponsor pitch, with angle and tone options. Copy, share or save drafts on
  the device.
- **Still true:** Workbench tools run offline with no AI key and no account.
  No ads. No trackers. MIT licensed. 122 automated checks pass (`node verify.js`);
  the Workbench suite has 29 checks. AI answers need a network.

Fixed links for every post:

- Demo: https://sourabh7300.github.io/aura/aura.html (add the UTM below per channel)
- Proof page: https://aura-live-81185.web.app/proof.html
- Sponsor: https://github.com/sponsors/sourabh7300
- Code: https://github.com/sourabh7300/aura
- Store: https://apps.microsoft.com/detail/9MTCTX1DBQ4H

UTM demo links:

- Product Hunt: `https://sourabh7300.github.io/aura/aura.html?utm_source=producthunt&utm_medium=launch`
- Hacker News: `https://sourabh7300.github.io/aura/aura.html?utm_source=hackernews&utm_medium=showhn`
- LinkedIn: `https://sourabh7300.github.io/aura/aura.html?utm_source=linkedin&utm_medium=post`
- X: `https://sourabh7300.github.io/aura/aura.html?utm_source=x&utm_medium=thread`

Do not post on all four channels on the same day. Give at least one day between them,
and reply to comments for the first 24 hours.

---

## 1. Product Hunt

**Name:** AURA

**Tagline (60 characters max):**

```
Offline Workbench, Hinglish voice, and chat that follows up
```

**Short description (260 characters max):**

```
AURA is a free assistant for Windows and the web. Its offline Workbench has notes, tasks, flashcards, a focus timer, calculator, CSV table reader and Social Radar. Voice works in English and Hinglish, and chat suggests the next question. No account, no ads.
```

**Topics:** Productivity, Open Source, Artificial Intelligence, Education

**First comment (maker comment):**

```
Hi Product Hunt, I am Sourabh, a CSE student in Jaipur, India, and the solo developer of AURA.

This update is about making AURA easier to use every day, not just to chat with.

Workbench now opens with one dashboard. You see how many notes, open tasks, flashcards, focus sessions, saved headlines and drafts you have, and tap a tile to jump to that tool. Tasks show a progress bar. Notes export as .txt, CSV tables export, calculator history can be cleared, and completed focus sessions are counted per day on your device. All of it runs offline with no AI key and no account.

The voice sheet now shows a Stop state while the mic is live and gives one-tap examples like "Time", "Open Workbench" or "Notes kholo". It answers greetings in English or Hinglish, and spoken commands can open Workbench tools.

Chat now adds follow-up question chips under the newest answer, plus two starters on the welcome screen: "Quiz me" and "Social post".

The new Social tab in Workbench collects public headlines from Google News RSS and Hacker News (refreshed every 10 minutes while the tab is active). You can search, save headlines, see trend words, and turn a headline into a LinkedIn post, an X thread split into 280-character tweets, a Reel script and caption, a WhatsApp message or a sponsor pitch. Drafts stay on your device.

What is honest about it: AURA is early. AI answers need a network. The desktop agent that controls Windows is Windows-only. I am one developer, and 122 automated checks pass before each deploy.

Try it: https://sourabh7300.github.io/aura/aura.html?utm_source=producthunt&utm_medium=launch
Proof page (numbers you can check with a command): https://aura-live-81185.web.app/proof.html
Code (MIT): https://github.com/sourabh7300/aura
Sponsor AURA (model keys, hosting, test devices): https://github.com/sponsors/sourabh7300

I would love feedback on one thing: which Workbench tool should I make deeper next? Thanks!
```

---

## 2. Hacker News (Show HN)

**Title (80 characters max):**

```
Show HN: AURA – offline Workbench, Hinglish voice, chat follow-ups
```

**Text:**

```
I am Sourabh, a CSE student in India. AURA is a free assistant I have been building for Windows and the web. It is one HTML front end with a small Node backend, MIT licensed.

This update adds three things, and most of it runs on the device:

1. Workbench dashboard. Notes, tasks, flashcards, focus sessions, saved headlines and drafts in one view. Tasks show a progress bar. Notes export as .txt, CSV tables export, calculator history clears, and completed focus sessions are counted per day in localStorage. No AI key, no account, no network.

2. Voice sheet. A Stop state while the mic is live, one-tap example chips (time, open Workbench, open Notes), English and Hinglish small talk, and voice commands that open Workbench tools. I also removed an old wrapper that made the intent parser call itself.

3. Chat follow-ups. Each new answer shows follow-up question chips, and the welcome screen has two new starters: "Quiz me" and "Social post".

There is also a Social tab in Workbench that reads public Google News RSS and Hacker News headlines (10-minute cache), lets you save or filter them, and turns a headline into a LinkedIn post, an X thread, a Reel script, a WhatsApp message or a sponsor pitch. Drafts stay local.

Things that are real limits: AI answers need a network, Workbench tools do not. The Windows agent is Windows-only. The project is early, so do not expect traction numbers. Before each deploy I run a local verify script; all 122 checks pass, including 29 checks for the Workbench.

Demo: https://sourabh7300.github.io/aura/aura.html?utm_source=hackernews&utm_medium=showhn
Proof page: https://aura-live-81185.web.app/proof.html
Code: https://github.com/sourabh7300/aura
Sponsor (model keys, hosting, test devices): https://github.com/sponsors/sourabh7300

Feedback welcome, especially from anyone who has built offline-first web tools.
```

---

## 3. LinkedIn

Attach `og-image.png` or a fresh screenshot of the Workbench dashboard. Do not attach
a screenshot of a screen that is not in the live app today.

```
Most assistants stop after one answer. I wanted the rest of the work to be easier too.

I built AURA, a free assistant for Windows and the web, and this week's update adds three things.

1. A Workbench dashboard
One screen shows your notes, open tasks, flashcards, completed focus sessions, saved headlines and drafts. Tap a tile to jump to that tool. Tasks show a progress bar, notes export as .txt, CSV tables export, calculator history can be cleared, and focus sessions are counted per day on your device.

2. A smoother voice panel
The sheet shows a Stop state while the mic is live and offers examples like "Time", "Open Workbench" or "Notes kholo". It answers greetings in English or Hinglish, and spoken commands can open Workbench tools such as Notes, Calculator or Social Radar.

3. A chat that keeps going
New answers now show follow-up question chips. The welcome screen adds two starters: "Quiz me" and "Social post".

Workbench also has a new Social tab. It reads public headlines from Google News RSS and Hacker News, refreshes every 10 minutes while active, and lets you turn a headline into a LinkedIn post, an X thread, a Reel script, a WhatsApp message or a sponsor pitch. Copy, share or save drafts on your device.

The best part for students like me: the Workbench tools run offline, with no AI key and no account. No ads. No trackers. Open source under MIT. 122 automated checks pass before each deploy.

Demo: https://sourabh7300.github.io/aura/aura.html?utm_source=linkedin&utm_medium=post
Proof page: https://aura-live-81185.web.app/proof.html
Sponsor AURA: https://github.com/sponsors/sourabh7300
Code: https://github.com/sourabh7300/aura

If you try it, tell me which Workbench tool you would use daily.

#AI #OpenSource #Hinglish #BuildInPublic #EdTech #Productivity
```

---

## 4. X thread (6 tweets, each 280 characters or less)

Attach a screenshot of the Workbench dashboard to tweet 1. Each tweet must be posted
as its own tweet in one thread. Do not add links to tweets 1 to 5; the last tweet has
all three.

**Tweet 1**

```
AURA has a new update: a Workbench dashboard, a smoother voice panel and a chat that follows up.

Free. No account. Open source. Mostly runs offline.
```

**Tweet 2**

```
The Workbench now opens with one overview: notes, open tasks, flashcards, focus sessions, saved headlines and drafts.

Tap a tile to jump to that tool. Tasks show a progress bar. Notes export as .txt, CSV tables export, calculator history clears.
```

**Tweet 3**

```
Voice got easier.

Tap Talk, wake Aura, or use the mic. While the mic is live you see Stop. One tap gives examples like "Time" or "Notes kholo".

It answers greetings in English or Hinglish.
```

**Tweet 4**

```
Chat now suggests the next question.

Every new answer shows follow-up chips, and the welcome screen adds two starters: "Quiz me" and "Social post".
```

**Tweet 5**

```
New Social tab in Workbench: public headlines from Google News RSS and Hacker News, refreshed every 10 minutes while active.

Turn any headline into a LinkedIn post, X thread, Reel script, WhatsApp message or sponsor pitch. Drafts stay on your device.
```

**Tweet 6**

```
Workbench runs offline with no AI key. Free and MIT licensed. 122 automated checks pass.

Demo: https://sourabh7300.github.io/aura/aura.html?utm_source=x&utm_medium=thread
Proof: https://aura-live-81185.web.app/proof.html
Sponsor: https://github.com/sponsors/sourabh7300
```
