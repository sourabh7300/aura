# AURA — launch aur growth plan

Ye file batati hai ki AURA ko logon tak kaise pahunchana hai. Har step ke saath
kaun karega, kitna time lagega aur safal kaise maanenge — sab likha hai.

App ka live link: https://sourabh7300.github.io/aura/aura.html

## 1. Goal

| Kab | Target |
|---|---|
| Hafta 1 | 300 log app kholen, 10 GitHub star |
| Hafta 4 | 3,000 log app kholen, 150 star, 200 PWA install |
| Hafta 12 | 15,000 log, 500 star, Play Store par 100 install |

Asli maap do cheez hain: kitne log wapas aate hain, aur kitne log study poll khelte hain.
Sirf page view se kuch nahi hota.

## 2. Ek line me AURA

**English:** "A free AI assistant you can talk to, show your camera or PDFs, and get quizzed by."

**Hinglish:** "Ek free AI assistant — bolo, camera dikhao, PDF daalo — aur wo tumse quiz bhi khele."

Doosri line hamesha yahi rakho. Har post, bio aur store listing me isi ko use karo.

## 3. Sabse pehle: jo sirf tum kar sakte ho (owner checklist)

Main code aur page ke andar ka kaam kar sakta hoon. Ye cheezein tumhare account
par hain, isliye tumhe ek baar karni hain:

1. **GitHub repo settings** (`github.com/sourabh7300/aura/settings`)
   - Description: `Free AI assistant — Hinglish chat, camera vision, PDF chat and timed study quizzes. PWA + Android.`
   - Website: `https://sourabh7300.github.io/aura/aura.html`
   - Topics (ye search me sabse zyada madad karte hain):
     `ai`, `ai-assistant`, `hinglish`, `voice-assistant`, `pwa`, `study-app`,
     `quiz-app`, `education`, `computer-vision`, `pdf-chat`, `javascript`,
     `offline-first`, `capacitor`, `android`, `llm`, `open-source`
   - Social preview: `Settings → Social preview → Upload` → repo ki `og-image.png` file chuno.
2. **Release banao**: `Releases → Draft a new release` → tag `v1.0.0` → title `AURA 1.0` →
   description me 5 lines (kya hai, kya kar sakta hai, link) → `og-image.png` attach karo.
3. **Google Search Console** (`search.google.com/search-console`): site add karo
   (`https://sourabh7300.github.io/`), phir `sitemap.xml` submit karo.
   Verification ke liye Search Console **HTML file** method chuno. Wo jo file naam deta hai
   (`google....html`), usse publish karo:

   ```
   node tools/add-google-verify.js <token>
   ```

   Ye file root par banti hai, dono repo me jaati hai, aur live URL 200 aane tak check karti hai.
4. **Bing Webmaster Tools**: wahi sitemap submit karo (DuckDuckGo Bing se aata hai).
5. **Product Hunt account** banao. Launch ke din se 7 din pehle profile ready rakhna.
6. **Play Console + Microsoft Partner Center**: `STORE_RELEASE_GUIDE.md` follow karo.
   `.aab` aur `.msixbundle` ke liye Android Studio/JDK aur PWABuilder chahiye.

## 4. Hafta-dar-hafta plan

### Hafta 1 — neev (publish)
- [x] PWA live, offline page, privacy policy, install prompt
- [x] Search tags, share image, `robots.txt`, `sitemap.xml`
- [ ] Repo description + topics + social preview (owner)
- [ ] `v1.0.0` release (owner)
- [ ] Search Console + Bing sitemap (owner)
- [ ] Play Store internal testing build (owner, guide ready)

### Hafta 2 — pehle 100 log
- College ke 3 WhatsApp group me demo video bhejo (30 second).
- 2 Reddit post: `r/developersIndia` aur `r/SideProject`.
- 1 LinkedIn post + 1 X thread.
- 3 dost jo app chalayein aur bug batayein. Unka naam README ke `Thanks` section me daalo.

### Hafta 3 — content
- 2 blog post (Dev.to aur Hashnode, same content):
  - "How I built a Hinglish study tutor that quizzes you and explains each step"
  - "Making a single-file AI app work offline with a service worker"
- Har post me live demo link aur ek screenshot.
- 2 short video (YouTube Shorts + Instagram Reels): "Camera vision demo", "Study poll demo".

### Hafta 4 — launch
- Product Hunt launch (Tuesday ya Wednesday, 12:01 AM Pacific).
- Show HN: `Show HN: AURA – a free AI assistant with Hinglish voice and study quizzes`.
- Reddit `r/InternetIsBeautiful` aur `r/india`.
- IndieHackers post: numbers ke saath ("0 se 300 users in 3 weeks").
- Directories me submit: `AlternativeTo`, `Futurepedia`, `There's An AI For That`, `BetaList`, `Product Hunt alternatives`.

## 5. Copy-paste drafts

### Product Hunt
**Tagline (60 chars):** `A free AI assistant that quizzes you while you study`

**Description:**
> AURA is a free AI assistant in the browser. Talk to it in English or Hinglish,
> show it your camera, drop a PDF, or ask it to quiz you on any topic.
> Every quiz is timed, gives one short hint, and then explains the answer step by step.
> If you miss a step, AURA makes you practise that exact step next.
> No sign-up. Works offline after the first visit. Install it from the browser or get it on Android.

**First comment:**
> Maker here. I built AURA because most study tools only give answers. AURA gives a
> question first, one hint, then the steps — and remembers what you got wrong.
> It runs as one HTML file with a small Node backend. Ask me anything.

### Show HN
> **Show HN: AURA – free AI assistant with Hinglish voice and step-by-step quizzes**
>
> I built a browser AI assistant that speaks English and Hinglish, can look at your
> camera, read PDFs, and run timed quizzes. The quiz part is the one I use daily:
> it sends a question, then one hint, then the explanation as numbered steps, and if
> you get a step wrong it drills that step.
>
> The app is one HTML file plus a Node backend, packaged as a PWA and an Android app.
> The service worker caches the shell, never the answers.
>
> Live: https://sourabh7300.github.io/aura/aura.html
> Code: https://github.com/sourabh7300/aura

### X thread
1. `I built a free AI assistant that speaks Hinglish, sees through your camera, and quizzes you while you study.`
2. `Ask: "quiz me on photosynthesis, college level". You get a 75-second question.`
3. `Get it wrong? It shows one hint, then the answer as steps. Not a paragraph — steps.`
4. `Missed step 3? One tap: "Practice missed step". It asks that step again.`
5. `It also remembers. Next session starts from your weak topics.`
6. `Free, no sign-up, installs from the browser. Live: sourabh7300.github.io/aura`

### WhatsApp / college group
> Bhai ek app banaya hai — AI se padhai. Topic bolo, wo timed quiz dega, hint dega,
> aur galat jawab par step-by-step samjh ayega. Free hai, login nahi chahiye:
> https://sourabh7300.github.io/aura/aura.html

### LinkedIn
> I shipped AURA, a free AI assistant that runs in the browser.
> It speaks English and Hinglish, reads your camera and PDFs, and turns any topic
> into a timed quiz with hints and step-by-step explanations. If you miss a step,
> it makes you practise that step.
> It is a PWA and an Android app, and it works offline after the first visit.
> Try it: https://sourabh7300.github.io/aura/aura.html

## 6. Store listing text (Play Store aur Microsoft Store)

**App name:** `AURA — AI study tutor`
**Short description (80 chars):** `Free AI assistant: Hinglish chat, camera vision, PDF chat, timed quizzes.`
**Full description:**

> AURA is a free AI assistant that helps you study.
>
> ASK IN ENGLISH OR HINGLISH
> Type or speak. AURA answers in the same language you used.
>
> QUIZ YOURSELF
> Say "quiz me on photosynthesis, college level". You get a timed question,
> one short hint, and then the answer written as numbered steps.
>
> PRACTISE WHAT YOU MISSED
> If you get a step wrong, tap "Practice missed step". AURA asks that exact step again.
>
> SEE WITH YOUR CAMERA
> Point the camera at a page or a diagram and ask what it means.
>
> READ YOUR PDFs
> Open a PDF and ask questions with page citations.
>
> WORKS OFFLINE
> After the first visit, the app opens without a network. Answers need a network.
>
> AURA is open source. No sign-up, no ads, no selling of your data.

**Keywords:** AI tutor, study app, quiz app, Hinglish, voice assistant, PDF chat, offline AI.

## 7. Kya na karo

- Paid ads mat chalao jab tak retention nahi pata. Paisa waste hota hai.
- Ek hi din me 10 jagah same post mat daalo. Reddit par ban ho jaoge.
- "Best AI ever" mat likho. Jo app karta hai, wahi likho.
- Har post me ek hi link rakho, UTM tag ke saath (neeche dekho).

## 8. Link tracking

Har channel ke liye alag link:

```
...aura.html?utm_source=producthunt&utm_medium=launch
...aura.html?utm_source=reddit&utm_medium=post&utm_campaign=hinglish_quiz
...aura.html?utm_source=x&utm_medium=thread
```

Search Console aur GitHub traffic page se pata chalega kaun sa channel kaam karta hai.

## 9. Har hafte ka report (5 minute)

Har Sunday ye 5 number likho:

1. Kitne log app khole (GitHub Pages traffic ya Search Console)
2. Kitne PWA install
3. Kitne GitHub star
4. Kitne study poll khele (backend `/health` counters)
5. Kaun sa channel sabse zyada laaya

Jo channel kaam nahi karta, usko band karo. Jo kaam karta hai, usme double karo.

## 10. Risk

- **Backend cost:** free AI keys khatam ho sakti hain. Render free plan so jaata hai.
  Keep-warm workflow chalu rakho, aur ek paid key backup rakho.
- **Abuse:** public app par spam aa sakta hai. Rate limit backend me hai, use kam na karo.
- **Privacy:** camera aur PDF user ke browser me rehte hain. Privacy page me yahi likha hai.
  Isko kabhi badalna mat.
