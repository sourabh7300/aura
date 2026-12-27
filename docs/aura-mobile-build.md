# AURA mobile — Android and iOS build guide

AURA mobile is one web app (`mobile.html`) wrapped by Capacitor 7 for both stores.
The same clean chat UI ships on Android and iOS: multiple local chats, streaming
answers, voice input (browser SpeechRecognition where it exists; otherwise the
button records 16 kHz WAV and sends it to `POST /v1/stt`, because Android WebView
and iOS have no SpeechRecognition), server voice reply (`/v1/tts`), one photo attach (photos
stay in saved chats), templates, Code mode, share/copy/retry, markdown tables,
headings and quotes, offline retry when the internet returns, an optional PIN
app lock (hash only), share/copy all chats, delete all chats, and an about sheet
fed by `/health`.

Tests for the page (no keys, no network):

```powershell
node mobile.test.js              # static contract, 39 checks
node tools/mobile-check.js       # real headless Chrome flow, 27 checks
```

App id: `io.github.sourabh7300.aura` · App name: `AURA`
Web build folder: `www/` (built by `node tools/build-mobile.js`)

---

## 0. After any web change (both platforms)

```powershell
cd "C:\Users\asus\OneDrive\Desktop\digital litteracy\AURA"
node tools/build-mobile.js
npx cap sync android
npx cap sync ios          # needs @capacitor/ios (already in package.json)
```

`tools/build-mobile.js` copies `mobile.html` as `www/index.html` plus the privacy
page, offline page, manifest and icons. `aura.html` (the desktop app) is not shipped
in the phone bundle.

Icons and splash art come from one place:

```powershell
node tools/make-icons.js
```

It draws the AURA mark with installed Chrome and updates:

- PWA + root icons (`icon-192/512`, `assets/icons/*`, `apple-touch-icon`)
- iOS: `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (1024)
  and the three `Splash.imageset/splash-2732x2732*.png` files
- Android: all `mipmap-*/ic_launcher*.png` densities and
  `drawable-{port,land}-*/splash.png` + `drawable/splash.png`

---

## 1. Android

Toolchain on this machine (already set up):

| What | Where |
|---|---|
| JDK 21 (Temurin) | `%LOCALAPPDATA%\Android\jdk21` |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` (platform 35, build-tools 35.0.0) |
| Upload keystore | `%USERPROFILE%\aura-keys\aura-release.jks` (values in `android/keystore.properties`, gitignored) |

The shell's default Java is 8, so point Gradle at JDK 21 for every build:

```powershell
$env:JAVA_HOME = "$env:LOCALAPPDATA\Android\jdk21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

cd android
.\gradlew.bat assembleRelease bundleRelease
```

Outputs:

- `android/app/build/outputs/apk/release/app-release.apk` — signed release APK for testing on a phone
- `android/app/build/outputs/bundle/release/app-release.aab` — Play Console upload bundle

Version is `versionCode 3` / `versionName "2.1"` in `android/app/build.gradle`. Raise
both before every Play upload.

Android manifest facts (keep them):

- `INTERNET`, `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`; camera and microphone
  are optional features so a device without them can still chat.
- `android:allowBackup="false"` — local chats are not copied into Google cloud backup.
- `android:windowSoftInputMode="adjustResize"` — the composer stays above the keyboard.
- `usesCleartextTraffic="false"` — the backend is HTTPS only.
- Launcher background colour `#05050A`, adaptive icon uses the AURA foreground.

Install the APK on a phone with `adb install -r android/app/build/outputs/apk/release/app-release.apk`
or copy it to the phone. Upload the `.aab` to Play Console → Testing → Internal testing.

If Gradle says `Unable to delete directory ... android\build`, a file in that folder
is locked (OneDrive sync or a running daemon). Close the locker or run
`.\gradlew.bat --stop`, then run the build again without `clean`.

---

## 2. iOS

The Xcode project is in `ios/App/App.xcworkspace` (Capacitor 7 template, bundle id
`io.github.sourabh7300.aura`, deployment target iOS 14.3 — the first iOS with
`getUserMedia` in WKWebView, which the mic recorder fallback needs). `Info.plist` already asks
for camera, microphone, photo library and speech recognition with plain-English
reasons, and sets `ITSAppUsesNonExemptEncryption = false` (HTTPS only).

An `.ipa` cannot be compiled on Windows: Apple's toolchain (Xcode + CocoaPods) runs
only on macOS. On a Mac with Xcode 15+:

```bash
cd AURA
node tools/build-mobile.js
npm ci
npx cap sync ios
cd ios/App
pod install --repo-update        # if CocoaPods is missing: brew install cocoapods
open App.xcworkspace
```

In Xcode:

1. Select the **App** target → Signing & Capabilities → choose your Apple Developer
   team. Keep the bundle id `io.github.sourabh7300.aura` (or your own reverse-DNS id
   if the first is not registered in your account).
2. Confirm version `2.0` and build number `2` (or higher).
3. Pick **Any iOS Device (arm64)** → Product → Archive.
4. In Organizer choose **Distribute App → App Store Connect → Upload**. WKWebView has
   no SpeechRecognition, so the mic button records 16 kHz WAV and calls `POST /v1/stt`
   (needs `NSMicrophoneUsageDescription`, already set, and iOS 14.3+).
5. In App Store Connect fill the app record, attach the build to a TestFlight group,
   then submit for review.

Command-line archive equivalent:

```bash
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release \
  -archivePath build/AURA.xcarchive archive
xcodebuild -exportArchive -archivePath build/AURA.xcarchive \
  -exportOptionsPlist ExportOptions.plist -exportPath build/ipa
```

Privacy answers for App Store Connect match the app: no account, no ads, no
trackers, chats stored only on the device; questions and attached photos are sent
to AURA's backend only to produce an answer; microphone audio is transcribed to text.
Privacy policy URL: `https://sourabh7300.github.io/aura/privacy-policy.html`.

`ios/App/App/public` is generated by `npx cap sync ios`; do not edit it by hand.

---

## 3. What is checked on Windows

```powershell
node syntax-check.js        # parses aura.html + mobile.html script blocks
node mobile.test.js         # 33 checks: features, palette, no account/ads, build wiring
node tools/build-mobile.js  # builds www/
npx cap sync android        # copies www/ into the Android project
npx cap sync ios            # copies www/ into the iOS project
```

The Android release build is verified on Windows. The iOS archive is built on a Mac
(the Xcode project and permissions are ready; CocoaPods install and signing happen
there).
