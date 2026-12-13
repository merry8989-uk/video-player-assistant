# Changelog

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
