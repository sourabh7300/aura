# AURA — PWA and Store Release Guide

This guide takes the AURA repo from a local build to a live PWA, a Microsoft Store
`.msixbundle`, and a signed Google Play `.aab`. Every command is PowerShell, run from
the repo root (`C:\Users\asus\OneDrive\Desktop\digital litteracy\AURA`).

---

## 0. What is already in the repo

| File | Job |
|---|---|
| `manifest.webmanifest` | W3C web app manifest. Installed name, colours, icons, shortcuts. |
| `assets/icons/` | `icon-192`, `icon-512` (any) and `maskable-192`, `maskable-512` (maskable). Build with `node tools/make-icons.js`. |
| `sw.js` | Service worker. App shell cached. The AURA backend is NetworkOnly, so no answer is served stale. `offline.html` is the fallback. |
| `offline.html` | Styled offline page for the installed app. |
| `privacy-policy.html` | Store-required public privacy policy. |
| `capacitor.config.json` | App id `io.github.sourabh7300.aura`, app name `AURA`, web dir `www`. |
| `tools/build-mobile.js` | Builds `www/` — only the files the installed app needs. |
| `android/` | Capacitor Android project, with CAMERA / RECORD_AUDIO / INTERNET / MODIFY_AUDIO_SETTINGS. |
| `package.json` | Capacitor dependencies and the release scripts. |

`manifest.json` at the repo root is **not** the PWA manifest. It is the Anna AI CLI app
manifest (schema 4). Keep it: `publish-all.js` checks it. The PWA manifest is
`manifest.webmanifest`, which both `aura.html` and `index.html` link.

---

## 1. Build, verify, and publish the PWA

```powershell
cd "C:\Users\asus\OneDrive\Desktop\digital litteracy\AURA"

# rebuild aura.html from hook.html, stamp the build, refresh standalone/
npm run build:pages

# icons (only when the logo changes)
node tools/make-icons.js

# the full gate: syntax, suites, phone layout, study cards, PWA surface
npm run verify
```

Expected last line: `all 105 checks passed`.

Serve the built site locally and check it by hand:

```powershell
npx http-server . -p 8080 -c-1
# open http://127.0.0.1:8080/aura.html
```

In Chrome DevTools → **Application**:

1. **Manifest** shows the name, colours, and all four icons with no warning.
2. **Service Workers** shows `sw.js` as *activated and running*.
3. **Cache Storage** shows `aura-shell-v6`.
4. Turn on **Offline** in the Network panel and reload. `offline.html` appears, or the
   cached app shell opens.

### Lighthouse

```powershell
npx lighthouse https://sourabh7300.github.io/aura/aura.html `
  --only-categories=pwa,performance,accessibility,best-practices `
  --output=html --output-path=.\lighthouse-aura.html `
  --chrome-flags="--headless=new"
start .\lighthouse-aura.html
```

### PWABuilder score

```powershell
start https://www.pwabuilder.com/reportcard?site=https://sourabh7300.github.io/aura/
```

Both tools need the live URL, so publish first:

```powershell
git add -A
git commit -m "PWA: manifest, service worker, offline page, privacy policy, store assets"
git push origin main
```

Then confirm the live files:

```powershell
$base = "https://sourabh7300.github.io/aura"
foreach ($p in @("aura.html","manifest.webmanifest","sw.js","offline.html","privacy-policy.html","assets/icons/icon-192.png","assets/icons/maskable-512.png")) {
  $r = Invoke-WebRequest "$base/$p" -Method Head -UseBasicParsing
  "{0,-38} {1}" -f $p, $r.StatusCode
}
```

All seven must print `200`. The privacy URL for both stores is:

```
https://sourabh7300.github.io/aura/privacy-policy.html
```

---

## 2. Microsoft Store — `.msixbundle` with PWABuilder

**Status (15 Dec 2026): live.** The listing is published as **AURA Assistant**, Store ID
`9MTCTX1DBQ4H` — `https://apps.microsoft.com/detail/9MTCTX1DBQ4H`. Publisher: Sourabh
Singh. Package: `.msixbundle` v1.0.1.0. A newer build needs a new package with a higher
version (for example `1.0.2.0`), uploaded in Partner Center, then certification again.
The steps below stay as the record of how the package was made.

Fee: **none**. Microsoft removed the individual registration fee. Start at
`https://storedeveloper.microsoft.com/` — that is the only entry point that shows the
free flow; Partner Center, Visual Studio or an old bookmark can still ask for the old
fee. The listing text, screenshots and forms answers are in `MS_STORE_LISTING.md`.

1. Open `https://www.pwabuilder.com/` and enter `https://sourabh7300.github.io/aura/`.
2. Wait for the report, then choose **Package for Stores** → **Windows**.
3. Settings:
   - Package ID: `SourabhSingh.AURA` (or any unique ID).
   - Publisher display name: `Sourabh Singh`.
   - App name: `AURA`.
   - Version: `1.0.0.0`.
   - Package type: **Store** (MSIX bundle).
4. Download the zip. It holds `AURA.msixbundle`, `AURA.classic.appx`, the icon set
   and a `PWA` folder with the generated service worker config.
5. Open **Partner Center** → `https://partner.microsoft.com/dashboard` → Apps →
   **New product** → *MSIX or PWA app*.
6. Reserve the name `AURA`, then upload the `.msixbundle` from the zip.
7. Fill the listing:
   - Privacy policy URL: `https://sourabh7300.github.io/aura/privacy-policy.html`
   - Support contact: `aashoksingh577@gmail.com`
   - Category: Productivity. Age rating: 3+.
   - Screenshots: at least one 1366×768. Use `screenshots/study-cards.jpg` and add
     desktop captures from the live site.
8. Submit for certification.

Local package check before upload (optional, needs the Windows SDK):

```powershell
# after copying AURA.msixbundle next to this script
Get-AuthenticodeSignature .\AURA.msixbundle | Format-List Status, SignerCertificate
```

PWABuilder signs the package for the Store. For a sideload build, run the generated
`Sign.ps1` from the zip instead.

---

## 3. Google Play — signed `.aab` from the Capacitor project

### 3.1 One-time setup

Android Studio is not needed. The build on 12 Dec 2026 used a JDK 21 and the Android
command-line tools only, both in the user folder:

| What | Where |
|---|---|
| JDK 21 (Temurin) | `%LOCALAPPDATA%\Android\jdk21` |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` |
| Installed SDK parts | `platform-tools`, `platforms;android-35`, `build-tools;35.0.0` |

Set both variables for the build shell:

```powershell
$env:JAVA_HOME = "$env:LOCALAPPDATA\Android\jdk21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
```

`android/local.properties` already points at the SDK (`sdk.dir=`), so Gradle finds it
even without `ANDROID_HOME`. It is gitignored.

Any other machine needs JDK 17 or newer. Gradle 8.11.1 and AGP 8.7.2 stop on Java 8.

### 3.2 Sync the web build into Android

Run this after **every** web change:

```powershell
cd "C:\Users\asus\OneDrive\Desktop\digital litteracy\AURA"
npm run build:pages
node tools/build-mobile.js
npx cap sync android
```

### 3.3 The upload keystore (already created — back it up)

The key was made on 12 Dec 2026 and rests **outside** the repo, so a clone can never
carry it:

```
C:\Users\asus\aura-keys\aura-release.jks     alias: aura, RSA 4096, 10000 days
```

The four signing values are in `android/keystore.properties`, which git ignores
(`.gitignore` line `android/keystore.properties`). `android/app/build.gradle` reads
that file and signs only when it exists; without it the release build is unsigned.

**Copy the `.jks` and `keystore.properties` to two safe places now.** Play needs the
same key for every future upload of `io.github.sourabh7300.aura`. If the key is lost
before the first upload, the app id is burned. After the first upload, turn on Play
App Signing so Google holds a copy too.

On a new machine, make a fresh key with:

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v `
  -keystore "$env:USERPROFILE\aura-keys\aura-release.jks" `
  -alias aura -keyalg RSA -keysize 4096 -validity 10000 `
  -dname "CN=Sourabh Singh, OU=AURA, O=AURA, L=Jaipur, ST=Rajasthan, C=IN"
```

Confirm `android/app/build.gradle` has `versionCode 1` and `versionName "1.0"`.
Raise both on every Play upload.

### 3.4 Build the `.aab`

```powershell
cd android
.\gradlew.bat clean bundleRelease
```

Build time on this machine: 4 min 11 s, output 4.6 MB.

```
android\app\build\outputs\bundle\release\app-release.aab
```

Check the signature and the manifest that shipped inside the bundle. `aapt2` cannot
read an `.aab`, so build a universal APK from it first with `bundletool`:

```powershell
java -jar bundletool.jar build-apks --bundle=app-release.aab `
  --output=aura.apks --mode=universal `
  --ks="$env:USERPROFILE\aura-keys\aura-release.jks" --ks-key-alias=aura
```

Unzip `aura.apks` (it holds `universal.apk`), then:

```powershell
& "$env:ANDROID_HOME\build-tools\35.0.0\aapt2.exe" dump badging universal.apk | findstr uses-permission
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" verify --print-certs universal.apk
& "$env:JAVA_HOME\bin\jarsigner.exe" -verify app-release.aab
```

You must see `android.permission.CAMERA`, `android.permission.RECORD_AUDIO`,
`android.permission.INTERNET`, and `android.permission.MODIFY_AUDIO_SETTINGS`, plus
Capacitor's own `io.github.sourabh7300.aura.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
(it adds that itself; it is not a device permission).

The universal APK from this build is at
`android/app/build/outputs/apk/universal/aura-universal.apk`. Install it on a phone to
try the app before you upload the bundle.

### 3.5 Upload to Play Console

1. `https://play.google.com/console` → **Create app**.
   - Name: `AURA — Multimodal AI Assistant`.
   - Default language: English (India) or English (US).
   - App or game: App. Free.
2. **App content** checklist:
   - Privacy policy: `https://sourabh7300.github.io/aura/privacy-policy.html`
   - Data safety: declare *Photos or videos* and *Audio* as processed for app
     functionality, not stored, shared with third parties (Groq, Google Gemini).
   - Camera and microphone: declare both, with the in-app purpose.
   - Content rating questionnaire: complete it. AI chat apps are usually rated 12+.
   - Target audience: 13+.
   - Ads: no.
3. **Testing → Internal testing**: upload `app-release.aab`, add your own email as a
   tester, and install from the opt-in link.
4. **Production**: promote the release after the internal test passes.

### 3.6 Icons for the stores

The Play listing needs a 512×512 PNG icon and a 1024×500 feature graphic.

```powershell
# icon
Copy-Item .\assets\icons\icon-512.png .\store-icon-512.png
# feature graphic: any 1024x500 PNG in the AURA palette
```

The Windows listing takes the PNGs from the PWABuilder zip.

---

## 4. Release checklist

- [ ] `npm run verify` prints `all 106 checks passed`.
- [ ] `sw.js` cache name bumped when the app shell changes (`aura-shell-v6` → `-v7`).
- [ ] Live `manifest.webmanifest`, `sw.js`, `offline.html`, `privacy-policy.html` all return 200.
- [ ] Chrome DevTools → Application: manifest clean, service worker activated, offline reload works.
- [ ] Lighthouse PWA installable, no console errors.
- [ ] Privacy URL opens in a logged-out browser.
- [ ] `node tools/build-mobile.js` then `npx cap sync android` after the last web change.
- [ ] `versionCode` and `versionName` raised in `android/app/build.gradle`.
- [ ] `.aab` built with the upload keystore, `aapt2` shows all four permissions.
- [ ] Play Data safety form matches `privacy-policy.html`.
- [ ] PWABuilder package uploaded to Partner Center with the same privacy URL.
- [ ] Keystore (`%USERPROFILE%\aura-keys\aura-release.jks`) and `android/keystore.properties` backed up, never committed.
- [ ] `.aab` signed: `jarsigner -verify app-release.aab` ends with a signer certificate line.
- [ ] All four permissions present in the universal APK's `aapt2 dump badging`.

---

## 5. Common failures

| Symptom | Cause | Fix |
|---|---|---|
| Install button missing | No manifest link, or an icon 404 | Run `node tools/make-icons.js`, then check the icon URLs in DevTools. |
| Old build after deploy | Service worker cache | `sw.js` ships network-first for pages; if it persists, bump `CACHE`. |
| `Manifest: property 'name' ignored` | A syntax error in the JSON | `node -e "JSON.parse(require('fs').readFileSync('manifest.webmanifest','utf8'))"`. |
| Camera fails in the Android app | Permission missing in the manifest | Keep the four permissions in `AndroidManifest.xml`, then `npx cap sync android`. |
| Gradle: `SDK location not found` | `ANDROID_HOME` unset | Set it in the same PowerShell window before `gradlew`. |
| Play rejects the upload | Wrong keystore, or `versionCode` reused | Rebuild with the same upload key and a higher `versionCode`. |
| Store rejects the listing | Privacy URL missing or not public | The URL must open without login. |
