# Video Player Assistant

A **non-AI**, fully local video player toolkit for Firefox (Manifest V3). It layers a control
panel over any HTML5 `<video>` element on any site: speed, A-B repeat, volume boost, subtitle
styling and sync, Picture-in-Picture, theatre mode, screenshot, clip recording, notes with
timestamps, chapter detection and customisable shortcuts.

No network requests. No remote code. No analytics. No AI model. Everything the extension knows
lives in `browser.storage.local` on your machine.

Version: **1.0.2**

---

## Data collection

The extension collects and transmits nothing. `manifest.json` declares this with
`browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`, which Firefox 140+
shows as "no data collected" in the install prompt. Because that key needs Firefox 140, the manifest
sets `strict_min_version: 140.0`.

## Install (development / temporary)

1. Download or clone this repo.
2. Open Firefox → `about:debugging#/runtime/this-firefox`
3. **Load Temporary Add-on…** → select `manifest.json` inside this folder.
4. Open any page with a video. A small **VA** button appears at the bottom right.
   Press `Alt+A` to open or close the panel.

Temporary add-ons disappear when Firefox restarts. For a permanent install, see
[`SUBMISSION.md`](SUBMISSION.md) (signed `.xpi` from addons.mozilla.org).

Chrome / Edge (for testing only): `chrome://extensions` → Developer mode → Load unpacked.

---


## v2 — controls on the video

- **Icon-only dock** that appears over the video (hover) — no text labels, only tooltips.
- **Gestures on the video**: swipe left/right = seek, swipe up/down on left half = brightness,
  right half = volume, double tap left/right = -10s / +10s, long press = 2x speed, single tap = show controls.
- **Escalating fast-forward**: hold (or tap repeatedly) the forward/back button — 5s, 10s, 20s, 30s, 50s.
- **Fullscreen bar**: exit (X) top-left, fit/fill toggle and PiP top-right.
- **PiP** now strips `disablepictureinpicture` and reports the real error if the browser refuses.
- **Every frame**: `all_frames: true` so the panel appears where the video actually lives (iframes too),
  and the stage only covers the video rectangle — never the rest of the page.
- **Brightness** is a CSS filter on the video (0.2x–2.5x), saved per session.

## Features

### Playback control
- Play / pause, seek bar with current, total and remaining time
- 10-second skip forward and back
- Playback speed 0.25x–3x presets plus any custom value up to 4x
- Frame-by-frame step forward and back (uses the FPS setting, default 30)
- A-B repeat: set point A and point B, the player loops that range
- Loop toggle
- Jump to the previous / next `<video>` on the same page

### Volume and audio
- Fine volume slider (0–100%) and mute
- Volume **boost** up to 300% (Web Audio `GainNode`)
- Stereo **balance** left/right (Web Audio `StereoPannerNode`)
- Audio track switch when the file exposes multiple `audioTracks`
- One-click **Audio FX off** to restore untouched audio

### Subtitles
- Custom caption renderer: size, colour, background, vertical position
- Track selection
- **Sync offset** from -10s to +10s (moves captions without touching the file)
- Native caption mode toggle
- Search inside captions and jump to the matching timestamp
- Copy the whole caption track with timestamps

### View modes
- Picture-in-Picture (button or `p`); the browser only allows this from a real click or keypress
- Fullscreen, theatre mode (video fills the viewport)
- Screen dim — everything except the video is darkened
- Zoom (1x–3x), rotate 90°, mirror
- Reset restores the site's original inline style

### Navigation
- Resume from where you left off (per video, with a "start from beginning" action)
- Direct timestamp jump from `?t=120`, `?t=120s` or `#t=120`
- Copy a timestamped link to the current moment
- Auto chapter detection from page/description text (`0:00 Intro` patterns)
- Custom markers with names

### Notes and utility
- Timestamped notes, click a note to jump to that moment
- Export notes as TXT, Markdown or JSON
- Screenshot of the current frame as PNG
- Clip recorder: mark start and end, records that range to WebM via `MediaRecorder`
- Download the video file when the page serves a plain HTTP(S) source
- Quality / source list from the `<source>` elements
- Customisable keyboard shortcuts (options page)

### Default shortcuts

| Key | Action | Key | Action |
|---|---|---|---|
| `Alt+A` | Panel on/off | `p` | Picture-in-Picture |
| `k` | Play / pause | `a` | Set A point |
| `j` / `l` | -10s / +10s | `b` | Set B point |
| `,` / `.` | Frame back / forward | `s` | Screenshot |
| `[` / `]` | Speed down / up | `n` | New note |
| `m` | Mute | `f` | Fullscreen |

Shortcuts are ignored while you type in a text field, and you can change or clear any of them in
the options page.

---

## How it works

The extension is a thin control layer. It never re-encodes or proxies your video.

1. **Video discovery** — the content script picks the largest visible `<video>` element, then keeps
   watching with a `MutationObserver` and a 3-second poll so single-page apps (YouTube-style
   navigation) re-bind when the player is replaced.
2. **Native properties** — play, seek, speed, volume, loop and PiP all go through the standard
   `HTMLMediaElement` API (`currentTime`, `playbackRate`, `volume`, `requestPictureInPicture()`).
3. **Custom UI in a Shadow DOM** — the panel lives in a closed-off shadow root, so page CSS cannot
   break it and its CSS cannot leak into the page.
4. **Captions** — the chosen `TextTrack` is set to `hidden` (cues load, native rendering stops) and
   the script draws the active cues into its own overlay, which is what makes styling and the
   offset possible.
5. **Audio** — boost and balance build `MediaElementSource → GainNode → StereoPanner → destination`.
6. **Audio safety** — the graph stays alive after "Audio FX off": gain 1 and pan 0 keep the sound, because a `MediaElementSource` that gets disconnected or suspended means silence.
7. **Persistence** — settings in `settings`, per-video resume position, markers and notes in
   `v:<origin+path>`. All in `browser.storage.local`.
8. **Screenshot / clip** — frame drawn to `<canvas>` → PNG; `captureStream()` + `MediaRecorder` → WebM.

### Known limits (by design of the web platform)

| Feature | Limit |
|---|---|
| Volume boost / balance | Web Audio silences cross-origin media that does not send CORS headers (most streaming sites). Panel shows a warning and an instant "Audio FX off". |
| Screenshot / thumbnail preview | Blocked on cross-origin video without CORS — the canvas becomes tainted, so the panel says so instead of failing silently. |
| Clip recorder | Needs `captureStream()`; DRM (EME) content cannot be captured. Records in real time. |
| Download / quality | Quality switching works when the page lists `<source>` options; a single MSE/HLS stream (YouTube, Netflix) can neither be switched nor downloaded. |
| Captions | Custom captions are **off by default**. If you turn them on and the chosen track has no cues (sites that draw captions in the DOM, like YouTube), the panel switches native captions back on and tells you. |
| Audio track switch | Requires `HTMLMediaElement.audioTracks`, which Firefox does not implement — the selector shows a single track there. |

---

## Files

```
manifest.json     MV3 manifest (Firefox: background.scripts, gecko id)
background.js     install defaults only — no logic, no network
content.js        the whole toolkit (UI, video control, captions, audio, notes)
popup.html/js     toolbar popup: per-site on/off, open panel, options
options.html/js   settings: shortcuts, defaults, backup / restore / clear
icons/            48, 96, 128 px
```

There is **no build step**. The shipped code is the source code — that is also what AMO reviewers
get (see `SUBMISSION.md`).

## Permissions

| Permission | Why |
|---|---|
| `storage` | settings, resume points, notes |
| `activeTab` | popup talking to the current tab |
| `content_scripts` on `<all_urls>` | the panel must be able to attach to a video on whatever site you use |

No host permissions are used for network access; the extension makes no requests.

## License

MIT — see [`LICENSE`](LICENSE).
