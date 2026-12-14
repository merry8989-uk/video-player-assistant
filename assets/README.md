# Listing assets

Sab images isi extension ke asli UI se banaye gaye hai (koi mockup nahi). Screenshots ek demo
page par liye gaye hai — panel, captions, chapters, notes sab extension ke real code se render hue hai.

## Icons (manifest + AMO)

| File | Size | Kahan |
|---|---|---|
| `icon-16.png` | 16×16 | `manifest.json` icons, toolbar |
| `icon-32.png` | 32×32 | `manifest.json` icons |
| `icon-48.png` | 48×48 | `manifest.json` icons, AMO listing |
| `icon-64.png` | 64×64 | optional (store/OS) |
| `icon-96.png` | 96×96 | `manifest.json` icons |
| `icon-128.png` | 128×128 | `manifest.json` icons, AMO listing |
| `icon-512.png` | 512×512 | AMO "icon" field (store page, 512×512 required) |

## Screenshots (1280×800)

| File | Kya dikhata hai |
|---|---|
| `screenshot-1-play.png` | Play tab — seek bar, ±10s, frame step, loop, A-B repeat, speed |
| `screenshot-2-subtitles.png` | Subs tab — custom caption size/colour/position, track, sync offset |
| `screenshot-3-navigation.png` | Nav tab — resume, chapters (page description se detect), markers |
| `screenshot-4-notes.png` | Notes tab — timestamped notes + TXT/MD/JSON export |

AMO par order yahi rakhna: play → subtitles → navigation → notes.

## Promo images

| File | Size | AMO field |
|---|---|---|
| `promo-440x280.png` | 440×280 | Small promo tile (listing sidebar) |
| `promo-920x680.png` | 920×680 | Large promo tile (featured placement) |
| `promo-1400x560.png` | 1400×560 | Marquee (homepage / category banner) |

## Rules jo follow kiye gaye

- Screenshots me asli UI hai, koi feature mock nahi.
- Text har size me crop nahi hota — font size box me fit karke chuna gaya hai.
- Icons 1024px par banaye aur neeche scale kiye, isliye 16px par bhi saaf hai.
