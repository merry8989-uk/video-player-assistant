# Changelog

## 2.5.3 — 2026-12-31

- **`update_url` manifest se hataya** — AMO-hosted add-on ke liye allowed nahi tha
  ("update_url is not allowed for Mozilla-hosted add-ons"). Ab update AMO khud deta hai.
- **`strict_min_version` 140 → 142** — `data_collection_permissions` Firefox for Android 142 me
  aaya, 140 par AMO warning deta tha. Ab wo warning bhi nahi.
- `updates.json` aur workflow ka usse juda step hataya (AMO listing me zaroorat nahi).


## 2.5.1 — 2026-12-26

- **Fix: audio-only khud se on ho jaata tha.** Placeholder card par CSS me `display: flex` tha jo
  HTML ke `hidden` attribute ko override kar deta tha — isliye card hamesha video ke upar dikhta tha
  aur lagta tha ki sirf audio chal raha hai. Ab `.audioph[hidden] { display: none !important; }`.
- Placeholder card me ab **"Video wapas dikhao"** button hai (audio pill ka ✕ bhi kaam karta hai).
- Default: video normal chalta hai; audio-only sirf user ke headphones button dabane par.


## 2.5.0 — 2026-12-26

- **Icon = action.** Mini player ke beech wala button ab wahi dikhata hai jo click se hoga:
  video paused ho to play sign, chal raha ho to pause sign.
- **Audio placeholder.** Sirf-audio mode me video ki jagah ek card dikhta hai — headphones icon,
  page ka title aur "Sirf audio chal raha hai". Video wapas karne par card hat jaata hai.

## 2.4.0 — 2026-12-26

- **Sirf audio mode.** Dock me headphones button — video chhup jaata hai (opacity 0), audio chalta rehta hai.
  Neeche right me ek chhota audio pill dikhta hai: page ka title, play/pause aur ✕ (video wapas dikhao).
- **Background me chalta rehta hai.** Tab background me jaane par site video pause kar de to extension
  use wapas play kar deta hai (audio-only mode me).
- Video badalne par mode khud lag jaata hai; detach par inline styles saaf ho jaate hai.


## 2.3.0 — 2026-12-26

- **Mini player ab draggable hai.** Upar wali patli bar (title + ✕) pakad ke kahin bhi khiskao — screen ke
  kinare tak. Position yaad rehti hai.
- **Resize / zoom.** Neeche right ke kone wale handle se window chhota-bada karo (200px se screen width tak),
  aspect ratio apne aap adjust hota hai.
- **Gestures mini me bhi chalte hai.** Swipe = seek, left half upar/neeche = brightness,
  right half = volume — wahi HUD mini ke upar bhi dikhta hai.
- **Beech me play/pause button.** Video paused ho to pause sign, chal raha ho to play sign — click karke toggle.
- Stage (HUD/caption) ab mini ke rectangle par lagta hai; dock aur topbar mini me chhup jaate hai.

## 2.2.0 — 2026-12-26

- **Bade video downloads.** HLS segments ab OPFS (browser ki disk) me stream hote hai, memory me nahi —
  isliye 600 MB ka cap hat gaya, ab 8 GB tak. Download ke waqt "HLS 12/240" progress toast aata hai.
  OPFS na ho to purana in-memory 600 MB path chalta hai.
- **Audio me download.** Download tab me naya audio button:
  1. pehle sniffed audio file (m4a/mp3) — direct
  2. HLS me alag audio playlist ho (`EXT-X-MEDIA:TYPE=AUDIO`) to wahi segments download hote hai
  3. warna video ke audio track ko MediaRecorder se real time record karke `.webm` (opus) save hota hai
- Background me `vpa:hls-info` message: master playlist ke variants aur audio playlists batata hai.


## 2.1.0 — 2026-12-26

- **Naya Download tab (icon).** Background me `webRequest` se har tab ke media URLs pakde jaate hai —
  video (mp4/webm/mkv…), audio, HLS (m3u8), images. Sheet me list dikhti hai, click karo aur download.
- **HLS (.m3u8) downloader.** Master playlist se best bandwidth wala variant chunta hai, segments
  download karke jodta hai, AES-128 encrypted HLS ko WebCrypto se decrypt karta hai, fMP4 (EXT-X-MAP)
  ko init segment ke saath jodta hai. 600 MB cap, download `downloads` API se hota hai.
- **Direct file download** ab `downloads.download()` se hota hai (filename site ke URL se).
- **Images.** Page ke saare `<img>` / srcset / picture images + sniffed images ki list, ek-ek ya
  "sab download" (30 tak, 300ms gap se).
- **Download current** — agar video blob/MSE hai to sniffed list me se video/HLS utha leta hai.
- Manifest: `downloads`, `webRequest` permission aur `host_permissions: <all_urls>`.
- Jo abhi nahi hota: DASH (.mpd) streams, DRM (Netflix/Prime), SAMPLE-AES HLS.


## 2.0.1 — 2026-12-26

- **PiP fix.** Firefox Android (aur purane browser) me `video.requestPictureInPicture` hota hi nahi —
  pehle seedha call hoti thi aur "is not a function" error aata tha. Ab API check hoti hai; na mile
  to **mini player** khul jaata hai: video 380×212 ke corner window me shift ho jaata hai (chalti
  rehti hai), close button se wapas apni jagah.
- `NotSupportedError` par bhi wahi fallback (DRM / policy wale sites).


## 2.0.0 — 2026-12-26

- **Naya UI: sirf icons.** Text buttons hata diye — video par ek patli dock (back, play, forward,
  speed badge, volume, brightness, PiP, fullscreen, settings) jo hover par aati hai aur 2.6s me chhup jaati hai.
- **Video par gestures.** Horizontal swipe = seek (HUD me +4s · 0:05), left half par upar/neeche =
  brightness (CSS filter 20%–250%), right half par upar/neeche = volume, double tap left/right = ∓10s,
  long press = 2x speed, single tap = controls dikhao.
- **Escalating fast-forward/back.** Button dabate raho ya baar-baar dabao: 5 → 10 → 20 → 30 → 50 second.
- **Fullscreen bar.** Upar left me exit (X), right me fit/fill toggle + PiP. Fullscreen hamara hai
  (documentElement) isliye overlay fullscreen me bhi dikhta hai.
- **PiP fix.** `disablepictureinpicture` attribute hata kar request karta hai, `pictureInPictureEnabled`
  check karta hai, aur asli error toast me dikhata hai.
- **Har frame par video detection.** `all_frames: true` (iframe wale players bhi), shadow DOM ke andar
  ke video bhi dhoondhta hai, aur stage sirf video ke rectangle par lagta hai — page ke baaki hisse par nahi.
- **Audio track select hata diya** (Firefox me `audioTracks` API hi nahi hai, wo row bekaar thi).


## 1.0.3 — 2026-12-14

- **Naya icon set.** 16 / 32 / 48 / 64 / 96 / 128 / 512 px, 1024 px par banaya gaya set se downscale.
  Manifest me 16, 32, 48, 96, 128 register hai; 512 AMO listing ke liye `assets/` me.
- **Listing assets.** `assets/` me 4 screenshots (1280x800, asli UI) aur 3 promo tiles
  (440x280, 920x680, 1400x560) hai. Details `assets/README.md` me.

## 1.0.2 — 2026-12-14

AMO validation ke baad:

- **`browser_specific_settings.gecko.data_collection_permissions` add kiya** — `required: ["none"]`.
  AMO ne 1.0.1 reject kiya tha: "The data_collection_permissions property is required for all new
  Firefox extensions". Ab install prompt par "no data collected" dikhega. Isi wajah se
  `strict_min_version` 140.0 kar diya (yeh key Firefox 140+ ki hai).
- **Chaaron `innerHTML` warnings gaye.** Panel template aur list rows ab `DOMParser` +
  `DocumentFragment` (`frag()` helper) se bante hai — `web-ext lint` ab 0 errors, 0 warnings.

## 1.0.1 — 2026-12-14

Audit ke baad fixes:

- **Audio FX off** ab audio band nahi karta. Pehle AudioContext `suspend` hone se awaz page reload tak gayab rehti thi; ab gain 1 + pan 0 rakhta hai.
- **Panel ke apne text box me typing** ab shortcut trigger nahi karti. `isTyping()` shadow DOM ke liye `composedPath()[0]` use karta hai, isliye note/search box me `k`, `j`, `s` jaise letters normal type hote hai.
- **Custom captions default off.** Pehle extension load hote hi native track `hidden` ho jaata tha; ab sirf aapke toggle par, aur agar track me cues na mile to native captions wapas on ho jaate hai (toast ke saath).
- **Quality select asli hai.** Pehle koi handler nahi tha aur har refresh par list reset hoti thi; ab `<source>` badalne par `vid.src` + `load()` chalta hai aur current time bana rehta hai.
- **"Tab switch par PiP" hata diya.** Browser `visibilitychange` par user gesture deta hi nahi, isliye woh checkbox jhoota feature tha. Manual PiP (button / `p`) waise hi hai.
- **Screenshot aur clip recorder** ka message sach bolta hai: cross-origin video par browser canvas block karta hai, ab wahi bataya jaata hai (pehle "Chrome me chalega" likha tha).
- Safai: dead line `S.boost = S.boost;`, unused `preview.ctx`, aur "Audio FX off" ka settings reset.

## 1.0.0 — 2026-12-13

Pehla release: playback control, A-B repeat, volume boost/balance, subtitle styling + sync + search,
PiP, theatre/dim/zoom/rotate, resume, chapters, markers, notes export, screenshot, clip recorder,
custom shortcuts.
