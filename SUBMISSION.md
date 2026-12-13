# Publishing on addons.mozilla.org (AMO)

This extension has **no build step, no bundler and no minification**. The source you push is
exactly the code that runs, so the "source code" upload AMO asks for is the same archive you
upload as the add-on — that keeps review fast.

## 1. Prepare a version bump

Edit `manifest.json`:

```json
"version": "1.0.0"   ->   "1.0.1"
```

Keep `browser_specific_settings.gecko.id` unchanged between versions — AMO uses it to recognise the
same add-on. Current id: `video-player-assistant@merry8989.dev`.

## 2. Build the two zips

The `.xpi` is just a zip with `manifest.json` at the root.

```bash
# add-on package
cd vpa
zip -r -FS ../video-player-assistant-1.0.0.xpi . -x "*.git*" -x "*.DS_Store"

# source package (identical content, separate file for the reviewer field)
zip -r -FS ../video-player-assistant-1.0.0-source.zip . -x "*.git*" -x "*.DS_Store"
```

## 3. Upload

1. Sign in at <https://addons.mozilla.org/developers/>
2. **Submit a New Add-on** → **On this site** (listed publicly) or **On your own** (self-distributed).
3. Upload `video-player-assistant-1.0.0.xpi`. AMO validates the manifest automatically.
4. Fill the listing:
   - **Name:** Video Player Assistant
   - **Summary:** Speed, A-B repeat, volume boost, subtitle styling and sync, PiP, screenshot, clip recorder, notes and chapters for any video — fully local, no AI, no tracking.
   - **Category:** Photos, Media & Video (secondary: Productivity)
   - **Tags:** video, player, subtitles, screenshot, productivity
   - **License:** MIT (upload `LICENSE` or pick "MIT License")
   - **Privacy policy:** required if you declare any data collection. This add-on collects nothing,
     so you can tick "This add-on does not collect or transmit any user data" — keep the text below
     as your reviewer note anyway.
5. **Source code:** choose "Yes, I need to submit source code" **only if** your package differs from
   the source. Here it does not, but uploading `-source.zip` anyway is harmless and reviewers
   appreciate it. Add this build instruction:
   > No build step. The uploaded XPI is byte-identical to the source zip; both are plain HTML/CSS/JS.
   > No dependencies, no bundler, no remote code.
6. Notes for reviewer (paste in the "Notes to Reviewer" box):

   > Extension injects a Shadow-DOM panel over the page's own `<video>` element and only uses
   > standard web APIs (HTMLMediaElement, TextTrack, Web Audio, MediaRecorder, canvas).
   > It makes no network requests at all; `storage` is used for settings, resume points and notes.
   > The `<all_urls>` content script is required because the panel must work on any site with a video.

7. Submit for review. Unlisted (self-distributed) reviews are usually much faster than listed ones.

## 4. After approval

- Listed: your add-on page goes live and Firefox users can install with one click.
- Unlisted: download the signed `.xpi` from the developer hub and share that file. Firefox installs
  it with a normal click because it carries a Mozilla signature.

## 5. Optional: sign from the command line

```bash
npx web-ext sign --api-key=<JWT issuer> --api-secret=<JWT secret> --channel=unlisted
```

Get the JWT credentials at <https://addons.mozilla.org/developers/applications/>.
`web-ext lint` is also useful before every upload:

```bash
npx web-ext lint --source-dir .
```

## Checklist before every upload

- [ ] `manifest.json` version bumped
- [ ] `node --check` clean on `background.js`, `content.js`, `popup.js`, `options.js`
- [ ] no `console.log` left in shipped files
- [ ] icons present at 48 / 96 / 128
- [ ] README and LICENSE in the package
- [ ] tested on a plain `<video>` page, a site with captions, and a single-page-app player
