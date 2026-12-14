/* ==========================================================================
   Video Player Assistant — content script
   A non-AI, local-only toolkit layered over any HTML5 <video> element.
   No network calls, no remote code, no data leaves the browser.
   ========================================================================== */
(() => {
  "use strict";
  if (window.__VPA_ACTIVE__) return;
  window.__VPA_ACTIVE__ = true;

  const api = typeof browser !== "undefined" ? browser : chrome;
  const VERSION = "1.0.3";

  const DEFAULTS = {
    enabled: true,
    sites: {},
    autoOpen: false,
    resume: true,
    fps: 30,
    speed: 1,
    boost: 100,
    balance: 0,
    subOn: false,
    subSize: 100,
    subColor: "#ffffff",
    subBg: "rgba(0,0,0,0.75)",
    subPos: 8,
    subOffset: 0,
    subNative: false,
    shortcuts: {
      togglePanel: "Alt+A",
      playPause: "k",
      back10: "j",
      fwd10: "l",
      frameBack: ",",
      frameFwd: ".",
      speedDown: "[",
      speedUp: "]",
      mute: "m",
      fullscreen: "f",
      pip: "p",
      markA: "a",
      markB: "b",
      screenshot: "s",
      note: "n"
    }
  };

  /* ---------------------------------------------------------------- state */
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let S = clone(DEFAULTS);
  let V = { time: 0, marks: [], notes: [] };
  let vkey = "";
  let vid = null;
  let host = null;
  let sh = null;
  let panelOpen = false;
  let tab = "play";
  let chapters = [];
  let ab = { a: null, b: null };
  let clip = { a: null, b: null, rec: null, chunks: [] };
  let view = { zoom: 1, rot: 0, mirror: false, theatre: false, dim: false };
  let viewOrig = "";
  let audioFx = { ac: null, src: null, gain: null, pan: null, node: null };
  let preview = { el: null, canvas: null, ok: true };
  let lastSave = 0;
  let lastTick = 0;
  let rafId = 0;
  let seeking = false;
  let subTrack = -1;
  let resumed = false;

  const $ = (sel) => (sh ? sh.querySelector(sel) : null);
  const $$ = (sel) => (sh ? [...sh.querySelectorAll(sel)] : []);

  // innerHTML ke bina HTML se nodes banao (AMO ka UNSAFE_VAR_ASSIGNMENT warning isse nahi aata)
  function frag(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const f = document.createDocumentFragment();
    while (doc.body.firstChild) f.appendChild(document.adoptNode(doc.body.firstChild));
    return f;
  }

  const fmt = (t) => {
    t = Math.max(0, Math.floor(Number(t) || 0));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  };

  const toSec = (str) => {
    const p = String(str).trim().split(":").map(Number);
    if (p.some((n) => isNaN(n))) return NaN;
    if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
    if (p.length === 2) return p[0] * 60 + p[1];
    return p[0];
  };

  /* -------------------------------------------------------------- storage */
  async function loadSettings() {
    try {
      const got = await api.storage.local.get("settings");
      S = merge(clone(DEFAULTS), got.settings || {});
    } catch (e) {
      S = clone(DEFAULTS);
    }
  }
  function merge(base, over) {
    for (const k in over || {}) {
      const v = over[k];
      if (v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object") {
        base[k] = merge(base[k], v);
      } else if (v !== undefined) {
        base[k] = v;
      }
    }
    return base;
  }
  function saveSettings() {
    try {
      api.storage.local.set({ settings: S });
    } catch (e) {}
  }
  async function loadVideoData() {
    try {
      const key = "v:" + vkey;
      const got = await api.storage.local.get(key);
      V = Object.assign({ time: 0, marks: [], notes: [] }, got[key] || {});
    } catch (e) {
      V = { time: 0, marks: [], notes: [] };
    }
  }
  function saveVideoData() {
    try {
      api.storage.local.set({ ["v:" + vkey]: V });
    } catch (e) {}
  }

  function videoKey() {
    const u = new URL(location.href);
    const p = new URLSearchParams(u.search);
    let id = "";
    for (const k of ["v", "id", "video", "vid", "watch", "episode"]) {
      const val = p.get(k);
      if (val) {
        id = k + "=" + val;
        break;
      }
    }
    if (!id) {
      const m = u.pathname.match(/(?:video|watch|v|embed)s?\/([A-Za-z0-9_-]{6,})/);
      if (m) id = m[1];
    }
    return u.origin + u.pathname + (id ? "?" + id : "");
  }

  /* ---------------------------------------------------------------- toast */
  let toastTimer = 0;
  function toast(msg, actionLabel, actionCb, ms) {
    const el = $(".toast");
    if (!el) return;
    el.innerHTML = "";
    const span = document.createElement("span");
    span.textContent = msg;
    el.appendChild(span);
    if (actionLabel && actionCb) {
      const b = document.createElement("button");
      b.textContent = actionLabel;
      b.addEventListener("click", () => {
        try {
          actionCb();
        } catch (e) {}
        el.hidden = true;
      });
      el.appendChild(b);
    }
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), ms || 4200);
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.style.display = "none";
    document.documentElement.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 4000);
  }

  /* ------------------------------------------------------------ shadow UI */
  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  .fab {
    position: fixed; right: 14px; bottom: 84px; z-index: 2147483000;
    width: 40px; height: 40px; border-radius: 10px; border: 1px solid #3a3f4b;
    background: #14161c; color: #e8ecf3; font-size: 12px; font-weight: 700;
    letter-spacing: .5px; cursor: pointer; opacity: .55; transition: opacity .15s;
    pointer-events: auto;
  }
  .fab:hover { opacity: 1; }
  .panel {
    position: fixed; right: 14px; bottom: 132px; z-index: 2147483001;
    width: 340px; max-height: 76vh; display: flex; flex-direction: column;
    background: #14161c; color: #e8ecf3; border: 1px solid #333844;
    border-radius: 12px; box-shadow: 0 12px 40px rgba(0,0,0,.55);
    pointer-events: auto; overflow: hidden; font-size: 12px;
  }
  .head { display: flex; align-items: center; justify-content: space-between;
    padding: 9px 10px; background: #1b1f27; border-bottom: 1px solid #2b3040; }
  .ttl { font-weight: 600; font-size: 12px; }
  .ttl em { color: #7c8798; font-style: normal; font-weight: 400; font-size: 10px; margin-left: 4px; }
  .x { background: none; border: 0; color: #9aa5b5; font-size: 14px; cursor: pointer; padding: 2px 4px; }
  .x:hover { color: #fff; }
  .tabs { display: flex; flex-wrap: wrap; gap: 2px; padding: 6px; background: #171b22; border-bottom: 1px solid #2b3040; }
  .tabs button { flex: 1 1 auto; padding: 4px 6px; font-size: 10.5px; border-radius: 6px;
    border: 1px solid transparent; background: #222834; color: #b7c1d0; cursor: pointer; }
  .tabs button.on { background: #2f6df6; border-color: #2f6df6; color: #fff; }
  .body { padding: 8px 10px 12px; overflow-y: auto; }
  .sec { display: none; }
  .sec.on { display: block; }
  .row { display: flex; align-items: center; gap: 6px; margin: 6px 0; flex-wrap: wrap; }
  .row > label { min-width: 74px; color: #9aa5b5; font-size: 11px; }
  button.b { padding: 5px 8px; border-radius: 6px; border: 1px solid #333a49;
    background: #222834; color: #dfe6f0; cursor: pointer; font-size: 11px; }
  button.b:hover { background: #2b3341; }
  button.b.on { background: #2f6df6; border-color: #2f6df6; color: #fff; }
  button.b:disabled { opacity: .45; cursor: not-allowed; }
  input[type=range] { flex: 1; min-width: 90px; accent-color: #2f6df6; }
  input[type=text], input[type=number], select, textarea {
    background: #0f1218; color: #e8ecf3; border: 1px solid #333a49;
    border-radius: 6px; padding: 4px 6px; font-size: 11px; }
  input[type=color] { width: 34px; height: 24px; background: none; border: 1px solid #333a49; border-radius: 6px; padding: 0; }
  .val { min-width: 44px; text-align: right; color: #cbd5e2; font-variant-numeric: tabular-nums; font-size: 11px; }
  .muted { color: #7c8798; font-size: 10.5px; line-height: 1.45; }
  .list { max-height: 150px; overflow-y: auto; border: 1px solid #262c38; border-radius: 8px; margin-top: 6px; }
  .item { display: flex; gap: 6px; align-items: center; padding: 5px 7px; border-bottom: 1px solid #1f242e; cursor: pointer; }
  .item:last-child { border-bottom: 0; }
  .item:hover { background: #1d2330; }
  .item .t { color: #6ea8ff; font-variant-numeric: tabular-nums; min-width: 44px; font-size: 10.5px; }
  .item .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item .d { color: #8d97a6; font-size: 10px; }
  .sep { height: 1px; background: #262c38; margin: 9px 0; }
  .caption {
    position: fixed; left: 50%; transform: translateX(-50%); z-index: 2147482999;
    max-width: 88vw; text-align: center; padding: 3px 9px; border-radius: 6px;
    line-height: 1.35; pointer-events: none; white-space: pre-wrap;
  }
  .dim { position: fixed; z-index: 2147482990; pointer-events: none;
    box-shadow: 0 0 0 9999px rgba(0,0,0,.78); }
  .toast {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    z-index: 2147483002; background: #1b1f27; color: #e8ecf3; border: 1px solid #333a49;
    border-radius: 9px; padding: 8px 12px; font-size: 12px; display: flex; gap: 10px;
    align-items: center; box-shadow: 0 8px 26px rgba(0,0,0,.5); pointer-events: auto; max-width: 80vw;
  }
  .toast button { background: #2f6df6; border: 0; color: #fff; padding: 4px 9px;
    border-radius: 6px; cursor: pointer; font-size: 11px; }
  .thumb { position: fixed; z-index: 2147483003; border: 1px solid #444b5c;
    border-radius: 6px; background: #000; pointer-events: none; }
  .kbd { display: inline-block; background: #222834; border: 1px solid #3a4152;
    border-radius: 4px; padding: 0 4px; font-size: 10px; color: #cbd5e2; }
  `;

  function buildPanel() {
    host = document.createElement("div");
    host.id = "vpa-root";
    host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483000;pointer-events:none;";
    sh = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS;
    sh.appendChild(style);

    const wrap = document.createElement("div");
    wrap.appendChild(frag(`
      <button class="fab" data-act="toggle" title="Video Player Assistant (Alt+A)">VA</button>
      <div class="panel" hidden>
        <div class="head">
          <span class="ttl">Video Player Assistant <em>v${VERSION}</em></span>
          <button class="x" data-act="close" title="Band karo">&#10005;</button>
        </div>
        <div class="tabs">
          <button data-tab="play" class="on">Play</button>
          <button data-tab="audio">Audio</button>
          <button data-tab="subs">Subs</button>
          <button data-tab="view">View</button>
          <button data-tab="nav">Nav</button>
          <button data-tab="notes">Notes</button>
          <button data-tab="util">Util</button>
          <button data-tab="keys">Keys</button>
        </div>
        <div class="body">
          <section class="sec on" data-sec="play">
            <div class="row">
              <button class="b" data-act="play" title="Play/Pause (k)">&#9654; / &#10073;&#10073;</button>
              <button class="b" data-act="back" title="10s peeche (j)">&#8722;10s</button>
              <button class="b" data-act="fwd" title="10s aage (l)">+10s</button>
            </div>
            <div class="row">
              <button class="b" data-act="frameB" title="Ek frame peeche">&#9664;|</button>
              <button class="b" data-act="frameF" title="Ek frame aage">|&#9654;</button>
              <button class="b" data-act="loop" title="Loop on/off">Loop</button>
              <button class="b" data-act="abA" title="A point (a)">A</button>
              <button class="b" data-act="abB" title="B point (b)">B</button>
              <button class="b" data-act="abClear">AB clear</button>
            </div>
            <div class="row"><span class="muted" id="abInfo">A-B repeat band hai</span></div>
            <div class="row">
              <input type="range" id="seek" min="0" max="1000" value="0" step="1" data-in="seek">
            </div>
            <div class="row">
              <span class="val" id="tCur">0:00</span>
              <span class="muted" style="flex:1;text-align:center" id="tDur">/ 0:00</span>
              <span class="val" id="tLeft">-0:00</span>
            </div>
            <div class="row">
              <label>Speed</label>
              <select id="spd" data-in="speed">
                <option value="0.25">0.25x</option><option value="0.5">0.5x</option>
                <option value="0.75">0.75x</option><option value="1">1x</option>
                <option value="1.25">1.25x</option><option value="1.5">1.5x</option>
                <option value="1.75">1.75x</option><option value="2">2x</option>
                <option value="2.5">2.5x</option><option value="3">3x</option>
              </select>
              <input type="number" id="spdCustom" min="0.1" max="4" step="0.05" style="width:64px" data-in="speedCustom" placeholder="custom">
              <button class="b" data-act="speedApply">Lagao</button>
            </div>
            <div class="row">
              <button class="b" data-act="prevVid">&laquo; pichla video</button>
              <button class="b" data-act="nextVid">agla video &raquo;</button>
            </div>
          </section>

          <section class="sec" data-sec="audio">
            <div class="row">
              <button class="b" data-act="mute" title="Mute (m)">Mute</button>
              <span class="val" id="volVal">100%</span>
            </div>
            <div class="row"><label>Volume</label><input type="range" id="vol" min="0" max="1" step="0.01" data-in="vol"></div>
            <div class="row"><label>Boost</label><input type="range" id="boost" min="100" max="300" step="5" data-in="boost"><span class="val" id="boostVal">100%</span></div>
            <div class="row"><label>Balance</label><input type="range" id="bal" min="-1" max="1" step="0.05" data-in="balance"><span class="val" id="balVal">C</span></div>
            <div class="row"><label>Audio track</label><select id="atrack" data-in="atrack"></select></div>
            <p class="muted">Boost aur Balance Web Audio se chalte hai. Jis site par video doosre domain se aata hai (YouTube, OTT) aur CORS allow nahi hai, waha audio mute ho sakta hai — turant "Audio FX off" dabao, awaz wapas aa jaayegi. Volume normal control hamesha kaam karta hai.</p>
            <div class="row"><button class="b" data-act="audioOff">Audio FX off</button></div>
          </section>

          <section class="sec" data-sec="subs">
            <div class="row">
              <button class="b" data-act="subToggle" id="subToggleBtn">Custom captions</button>
              <button class="b" data-act="subNative" id="subNativeBtn">Native captions</button>
            </div>
            <div class="row"><label>Track</label><select id="subTrack" data-in="subTrack"></select></div>
            <div class="row"><label>Size</label><input type="range" id="subSize" min="60" max="220" step="5" data-in="subSize"><span class="val" id="subSizeVal">100%</span></div>
            <div class="row"><label>Colour</label><input type="color" id="subColor" data-in="subColor">
              <label style="min-width:auto">BG</label><input type="text" id="subBg" style="width:120px" data-in="subBg"></div>
            <div class="row"><label>Position</label><input type="range" id="subPos" min="2" max="40" step="1" data-in="subPos"><span class="val" id="subPosVal">8%</span></div>
            <div class="row"><label>Sync</label><input type="range" id="subOff" min="-10" max="10" step="0.1" data-in="subOffset"><span class="val" id="subOffVal">0s</span></div>
            <div class="sep"></div>
            <div class="row"><input type="text" id="subQ" style="flex:1" placeholder="caption me dhundo..." data-in="subQ">
              <button class="b" data-act="subSearch">Search</button>
              <button class="b" data-act="subCopy">Copy all</button></div>
            <div class="list" id="subResults" hidden></div>
          </section>

          <section class="sec" data-sec="view">
            <div class="row">
              <button class="b" data-act="pip" title="PiP (p)">PiP</button>
              <button class="b" data-act="fs" title="Fullscreen (f)">Fullscreen</button>
              <button class="b" data-act="theatre">Theatre</button>
              <button class="b" data-act="dim">Dim</button>
            </div>
            <div class="row"><label>Zoom</label><input type="range" id="zoom" min="1" max="3" step="0.05" data-in="zoom"><span class="val" id="zoomVal">1.00x</span></div>
            <div class="row">
              <button class="b" data-act="rot">Rotate 90&deg;</button>
              <button class="b" data-act="mirror">Mirror</button>
              <button class="b" data-act="resetView">Reset</button>
            </div>
            <div class="row"><label style="min-width:auto"><span class="muted">PiP ke liye upar wala button ya <span class="kbd">p</span> dabao</span></label></div>
            <p class="muted">Theatre aur zoom site ke player par CSS lagate hai. Reset dabane par sab wapas original ho jaata hai.</p>
          </section>

          <section class="sec" data-sec="nav">
            <div class="row"><span class="muted" id="resumeInfo">Resume: -</span>
              <button class="b" data-act="resumeClear">Clear</button></div>
            <div class="row">
              <button class="b" data-act="tsCopy">Timestamp link copy</button>
              <button class="b" data-act="chapReload">Chapters dhoondo</button>
            </div>
            <div class="row"><input type="text" id="markName" style="flex:1" placeholder="marker ka naam (optional)" data-in="markName">
              <button class="b" data-act="markAdd">Marker +</button></div>
            <div class="list" id="chapList"></div>
          </section>

          <section class="sec" data-sec="notes">
            <div class="row"><input type="text" id="noteText" style="flex:1" placeholder="is waqt ke liye note likho..." data-in="noteText">
              <button class="b" data-act="noteAdd">Add</button></div>
            <div class="list" id="noteList"></div>
            <div class="row">
              <button class="b" data-act="noteTxt">Export TXT</button>
              <button class="b" data-act="noteMd">Export MD</button>
              <button class="b" data-act="noteJson">Export JSON</button>
            </div>
          </section>

          <section class="sec" data-sec="util">
            <div class="row">
              <button class="b" data-act="shot" title="Screenshot (s)">Screenshot PNG</button>
              <button class="b" data-act="dl">Video download</button>
            </div>
            <div class="row"><label>Quality</label><select id="quality" data-in="quality"></select></div>
            <div class="sep"></div>
            <div class="row">
              <button class="b" data-act="clipA">Start = yaha</button>
              <button class="b" data-act="clipB">End = yaha</button>
            </div>
            <div class="row"><span class="muted" id="clipInfo">Clip: set start aur end</span></div>
            <div class="row"><button class="b" data-act="clipRec" id="clipRecBtn">Clip record (WebM)</button></div>
            <p class="muted">Clip browser ke MediaRecorder se banta hai — real time me record hota hai, isliye clip ki length jitna time lagega. DRM wale video record nahi ho sakte.</p>
            <div class="sep"></div>
            <div class="row"><button class="b" data-act="settings">Settings / shortcuts</button></div>
            <p class="muted" id="statusLine">v${VERSION}</p>
          </section>

          <section class="sec" data-sec="keys">
            <div id="keysList" class="list" style="max-height:none"></div>
            <div class="row"><button class="b" data-act="settings">Shortcuts badlo</button></div>
            <p class="muted">Shortcut sirf tab chalta hai jab page par video ho aur aap kisi text box me type nahi kar rahe.</p>
          </section>
        </div>
      </div>
      <div class="caption" hidden></div>
      <div class="dim" hidden></div>
      <div class="toast" hidden></div>
      <canvas class="thumb" hidden></canvas>
    `));
    while (wrap.firstChild) sh.appendChild(wrap.firstChild);
    document.documentElement.appendChild(host);

    sh.addEventListener("click", onClick, true);
    sh.addEventListener("input", onInput, true);
    sh.addEventListener("change", onInput, true);
  }

  /* ------------------------------------------------------------ UI wiring */
  function onClick(e) {
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) {
      tab = tabBtn.dataset.tab;
      $$(".tabs button").forEach((b) => b.classList.toggle("on", b === tabBtn));
      $$(".sec").forEach((s) => s.classList.toggle("on", s.dataset.sec === tab));
      refresh();
      return;
    }
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    const map = {
      toggle: () => togglePanel(true),
      close: () => togglePanel(false),
      play: () => togglePlay(),
      back: () => nudge(-10),
      fwd: () => nudge(10),
      frameB: () => stepFrame(-1),
      frameF: () => stepFrame(1),
      loop: () => {
        if (!vid) return;
        vid.loop = !vid.loop;
        btn.classList.toggle("on", vid.loop);
        toast(vid.loop ? "Loop on" : "Loop off");
      },
      abA: () => setAB("a"),
      abB: () => setAB("b"),
      abClear: () => {
        ab = { a: null, b: null };
        renderAB();
        toast("A-B repeat band");
      },
      speedApply: () => {
        const c = $("#spdCustom").value;
        const v = Number(c);
        if (v > 0.05 && v <= 4) setSpeed(v);
      },
      prevVid: () => hopVideo(-1),
      nextVid: () => hopVideo(1),
      mute: () => {
        if (!vid) return;
        vid.muted = !vid.muted;
        btn.classList.toggle("on", vid.muted);
        syncVolumeUI();
      },
      audioOff: () => resetAudioFx(),
      subToggle: () => {
        S.subOn = !S.subOn;
        saveSettings();
        applySubs();
        refresh();
      },
      subNative: () => {
        S.subNative = !S.subNative;
        saveSettings();
        applySubs();
        refresh();
      },
      subSearch: () => searchSubs(),
      subCopy: () => copySubs(),
      pip: () => togglePiP(),
      fs: () => toggleFs(),
      theatre: () => {
        view.theatre = !view.theatre;
        applyView();
      },
      dim: () => {
        view.dim = !view.dim;
        applyView();
      },
      rot: () => {
        view.rot = (view.rot + 90) % 360;
        applyView();
      },
      mirror: () => {
        view.mirror = !view.mirror;
        applyView();
      },
      resetView: () => {
        view = { zoom: 1, rot: 0, mirror: false, theatre: false, dim: false };
        applyView();
      },
      resumeClear: () => {
        V.time = 0;
        saveVideoData();
        refresh();
        toast("Resume point clear");
      },
      tsCopy: () => {
        if (!vid) return;
        const u = new URL(location.href);
        u.searchParams.set("t", Math.floor(vid.currentTime) + "s");
        copy(u.toString());
      },
      chapReload: () => {
        parseChapters();
        toast(chapters.length + " chapters mile");
      },
      markAdd: () => {
        if (!vid) return;
        const name = ($("#markName") || {}).value || "";
        V.marks.push({ t: Math.floor(vid.currentTime), name: name.trim() || "Marker" });
        $("#markName").value = "";
        saveVideoData();
        renderNav();
      },
      noteAdd: () => {
        if (!vid) return;
        const inp = $("#noteText");
        const txt = (inp.value || "").trim();
        if (!txt) return;
        V.notes.push({ t: Math.floor(vid.currentTime), text: txt });
        inp.value = "";
        saveVideoData();
        renderNotes();
        toast("Note add hua " + fmt(vid.currentTime));
      },
      noteTxt: () => exportNotes("txt"),
      noteMd: () => exportNotes("md"),
      noteJson: () => exportNotes("json"),
      shot: () => screenshot(),
      dl: () => downloadSource(),
      clipA: () => {
        if (!vid) return;
        clip.a = vid.currentTime;
        renderClip();
      },
      clipB: () => {
        if (!vid) return;
        clip.b = vid.currentTime;
        renderClip();
      },
      clipRec: () => (clip.rec ? stopClip() : startClip()),
      settings: () => {
        try {
          api.runtime.openOptionsPage();
        } catch (err) {}
      }
    };
    if (map[act]) {
      try {
        map[act]();
      } catch (err) {
        toast("Error: " + err.message);
      }
    }
  }

  function onInput(e) {
    const el = e.target;
    const key = el.dataset.in;
    if (!key || !vid) return;
    const num = Number(el.value);
    switch (key) {
      case "seek":
        seeking = true;
        vid.currentTime = (num / 1000) * (vid.duration || 0);
        updateTime();
        setTimeout(() => (seeking = false), 250);
        break;
      case "vol":
        vid.muted = false;
        vid.volume = Math.min(1, Math.max(0, num));
        syncVolumeUI();
        break;
      case "boost":
        S.boost = num;
        applyAudio();
        saveSettings();
        refresh();
        break;
      case "balance":
        S.balance = num;
        applyAudio();
        saveSettings();
        refresh();
        break;
      case "atrack":
        setAudioTrack(num);
        break;
      case "subTrack":
        subTrack = num;
        applySubs();
        break;
      case "subSize":
        S.subSize = num;
        saveSettings();
        applySubs();
        refresh();
        break;
      case "subColor":
        S.subColor = el.value;
        saveSettings();
        applySubs();
        break;
      case "subBg":
        S.subBg = el.value;
        saveSettings();
        applySubs();
        break;
      case "subPos":
        S.subPos = num;
        saveSettings();
        applySubs();
        refresh();
        break;
      case "subOffset":
        S.subOffset = num;
        saveSettings();
        applySubs();
        refresh();
        break;
      case "subQ":
        break;
      case "zoom":
        view.zoom = num;
        applyView();
        refresh();
        break;
      case "quality":
        setQuality(num);
        break;
      default:
        break;
    }
  }

  /* --------------------------------------------------------------- video */
  function findVideo() {
    const all = [...document.querySelectorAll("video")];
    const good = all.filter((v) => v.offsetWidth > 120 && v.offsetHeight > 80);
    const pool = good.length ? good : all;
    pool.sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight);
    return pool[0] || null;
  }

  function attach(v) {
    if (!v || v === vid) return;
    detach();
    vid = v;
    viewOrig = v.getAttribute("style") || "";
    resumed = false;
    ab = { a: null, b: null };
    clip = { a: null, b: null, rec: null, chunks: [] };
    view = { zoom: 1, rot: 0, mirror: false, theatre: false, dim: false };
    chapters = [];
    subTrack = -1;
    vkey = videoKey();
    loadVideoData().then(() => {
      renderNav();
      renderNotes();
      applyResume();
    });
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", refresh);
    v.addEventListener("ratechange", refresh);
    v.addEventListener("volumechange", refresh);
    v.addEventListener("texttrackchange", applySubs);
    try {
      v.playbackRate = S.speed || 1;
    } catch (e) {}
    applyView();
    buildTracks();
    applySubs();
    parseChapters();
    refresh();
    if (S.autoOpen && !panelOpen) togglePanel(true);
  }

  function detach() {
    if (!vid) return;
    vid.removeEventListener("loadedmetadata", onMeta);
    vid.removeEventListener("play", onPlay);
    vid.removeEventListener("pause", refresh);
    vid.removeEventListener("ratechange", refresh);
    vid.removeEventListener("volumechange", refresh);
    vid.removeEventListener("texttrackchange", applySubs);
    resetViewStyle();
    // audio graph ko band mat karo: MediaElementSource lagne ke baad disconnect = silence
    if (audioFx.gain) audioFx.gain.gain.value = 1;
    if (audioFx.pan) audioFx.pan.pan.value = 0;
    vid = null;
  }

  function onMeta() {
    updateTime();
    applyResume();
    buildTracks();
    parseChapters();
    refresh();
  }
  function onPlay() {
    refresh();
  }

  function applyResume() {
    if (!vid || resumed) return;
    if (!S.resume) return;
    const t = V.time || 0;
    if (t > 15 && vid.duration && t < vid.duration - 15 && Math.abs(vid.currentTime - t) > 5) {
      vid.currentTime = t;
      toast("Resume: " + fmt(t) + " se shuru", "Shuru se", () => {
        vid.currentTime = 0;
      });
    }
    // URL timestamp (?t=120 / ?t=120s / #t=120)
    const u = new URL(location.href);
    const tp = u.searchParams.get("t") || u.searchParams.get("start") || (u.hash.match(/t=(\d+)/) || [])[1];
    if (tp) {
      const sec = toSec(String(tp).replace(/s$/, ""));
      if (!isNaN(sec) && sec > 0 && Math.abs(vid.currentTime - sec) > 2) {
        vid.currentTime = sec;
      }
    }
    resumed = true;
  }

  /* ------------------------------------------------------------ transport */
  function togglePlay() {
    if (!vid) return;
    if (vid.paused) vid.play().catch(() => toast("Play block hua — page par ek click karo"));
    else vid.pause();
    refresh();
  }
  function nudge(d) {
    if (!vid) return;
    vid.currentTime = Math.max(0, Math.min(vid.duration || 1e9, vid.currentTime + d));
    updateTime();
  }
  function stepFrame(dir) {
    if (!vid) return;
    vid.pause();
    const fps = Number(S.fps) > 1 ? Number(S.fps) : 30;
    vid.currentTime = Math.max(0, vid.currentTime + dir / fps);
    updateTime();
  }
  function setSpeed(v) {
    if (!vid) return;
    vid.playbackRate = Math.min(4, Math.max(0.05, v));
    S.speed = vid.playbackRate;
    saveSettings();
    refresh();
    toast("Speed " + vid.playbackRate + "x");
  }
  function hopVideo(dir) {
    const list = [...document.querySelectorAll("video")].filter((v) => v.offsetWidth > 60);
    if (list.length < 2) return toast("Is page par ek hi video hai");
    const i = list.indexOf(vid);
    const next = list[(i + dir + list.length) % list.length];
    attach(next);
    next.scrollIntoView({ block: "center", behavior: "smooth" });
    toast("Video " + ((i + dir + list.length) % list.length + 1) + "/" + list.length);
  }
  function setAB(which) {
    if (!vid) return;
    if (which === "a") {
      ab.a = vid.currentTime;
      if (ab.b !== null && ab.b <= ab.a) ab.b = null;
    } else {
      ab.b = vid.currentTime;
      if (ab.a === null || ab.b <= ab.a) {
        ab.b = null;
        toast("B, A ke baad hona chahiye");
      }
    }
    renderAB();
  }
  function renderAB() {
    const info = $("#abInfo");
    if (!info) return;
    if (ab.a !== null && ab.b !== null) info.textContent = "A-B loop: " + fmt(ab.a) + " → " + fmt(ab.b);
    else if (ab.a !== null) info.textContent = "A set: " + fmt(ab.a) + " — ab B dabao";
    else info.textContent = "A-B repeat band hai";
  }

  /* --------------------------------------------------------------- audio */
  function ensureAudio() {
    if (!vid) return false;
    if (audioFx.ac && audioFx.node === vid) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!audioFx.ac) audioFx.ac = new AC();
      if (audioFx.ac.state === "suspended") audioFx.ac.resume();
      if (audioFx.src) {
        try {
          audioFx.src.disconnect();
        } catch (e) {}
      }
      const src = audioFx.ac.createMediaElementSource(vid);
      const gain = audioFx.ac.createGain();
      let pan = null;
      if (audioFx.ac.createStereoPanner) pan = audioFx.ac.createStereoPanner();
      src.connect(gain);
      if (pan) {
        gain.connect(pan);
        pan.connect(audioFx.ac.destination);
      } else {
        gain.connect(audioFx.ac.destination);
      }
      audioFx.src = src;
      audioFx.gain = gain;
      audioFx.pan = pan;
      audioFx.node = vid;
      return true;
    } catch (e) {
      toast("Audio FX available nahi: " + e.message);
      return false;
    }
  }

  function applyAudio() {
    if (!vid) return;
    const wantFx = Number(S.boost) > 100 || Number(S.balance) !== 0;
    if (wantFx) {
      if (!ensureAudio()) return;
      if (audioFx.gain) audioFx.gain.gain.value = Math.max(1, Number(S.boost) / 100);
      if (audioFx.pan) audioFx.pan.pan.value = Math.max(-1, Math.min(1, Number(S.balance)));
    } else if (audioFx.gain) {
      audioFx.gain.gain.value = 1;
      if (audioFx.pan) audioFx.pan.pan.value = 0;
    }
  }

  function resetAudioFx() {
    // MediaElementSource ek baar ban jaane ke baad audio hamesha graph se guzarta hai,
    // isliye context ko suspend karna = permanent silence. Gain 1 + pan 0 = normal awaz.
    if (audioFx.gain) audioFx.gain.gain.value = 1;
    if (audioFx.pan) audioFx.pan.pan.value = 0;
    if (audioFx.ac && audioFx.ac.state === "suspended") {
      try {
        audioFx.ac.resume();
      } catch (e) {}
    }
    S.boost = 100;
    S.balance = 0;
    saveSettings();
    refresh();
    toast("Audio FX off — awaz normal");
  }

  function buildTracks() {
    const sel = $("#atrack");
    if (!sel) return;
    sel.innerHTML = "";
    const tracks = vid && vid.audioTracks ? [...vid.audioTracks] : [];
    if (!tracks.length) {
      const o = document.createElement("option");
      o.textContent = "ek hi audio track (site control)";
      o.value = "-1";
      sel.appendChild(o);
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    tracks.forEach((t, i) => {
      const o = document.createElement("option");
      o.value = i;
      o.textContent = (t.label || t.language || "track " + (i + 1)) + (t.enabled ? " ✓" : "");
      sel.appendChild(o);
    });
  }
  function setAudioTrack(i) {
    if (!vid || !vid.audioTracks) return;
    [...vid.audioTracks].forEach((t, idx) => (t.enabled = idx === Number(i)));
  }
  function syncVolumeUI() {
    const v = $("#vol");
    if (v) v.value = String(vid ? vid.volume : 1);
    const vv = $("#volVal");
    if (vv) vv.textContent = Math.round((vid ? vid.volume : 1) * 100) + "%";
    const mb = $('[data-act="mute"]');
    if (mb) mb.classList.toggle("on", !!(vid && vid.muted));
  }

  /* ---------------------------------------------------------------- subs */
  function applySubs() {
    if (!vid) return;
    const overlay = $(".caption");
    if (!overlay) return;
    const tracks = vid.textTracks ? [...vid.textTracks] : [];
    const sel = $("#subTrack");
    if (sel) {
      const prev = subTrack;
      sel.innerHTML = "";
      if (!tracks.length) {
        const o = document.createElement("option");
        o.textContent = "koi caption track nahi mila";
        o.value = "-1";
        sel.appendChild(o);
        sel.disabled = true;
      } else {
        sel.disabled = false;
        tracks.forEach((t, i) => {
          const o = document.createElement("option");
          o.value = i;
          o.textContent = t.label || t.language || "track " + (i + 1);
          sel.appendChild(o);
        });
        if (prev >= 0 && prev < tracks.length) sel.value = String(prev);
        else if (tracks.length) {
          subTrack = 0;
          sel.value = "0";
        }
      }
    }
    if (subTrack < 0 && tracks.length) subTrack = 0;

    tracks.forEach((t, i) => {
      try {
        if (S.subNative) {
          t.mode = i === subTrack ? "showing" : "disabled";
        } else if (S.subOn) {
          t.mode = i === subTrack ? "hidden" : "disabled";
        } else {
          t.mode = "disabled";
        }
      } catch (e) {}
    });

    // agar chuni hui track me cues hi nahi hai (jaise DOM captions wali site),
    // to user ke captions chup-chaap gayab na ho — native par wapas
    clearTimeout(applySubs._t);
    if (S.subOn && !S.subNative) {
      applySubs._t = setTimeout(() => {
        if (!S.subOn || S.subNative || !vid) return;
        const cur = vid.textTracks ? vid.textTracks[subTrack] : null;
        if (cur && (!cur.cues || cur.cues.length === 0)) {
          S.subOn = false;
          S.subNative = true;
          saveSettings();
          applySubs();
          toast("Is track me cues nahi mile — native captions on kar diye");
        }
      }, 1500);
    }

    overlay.hidden = !S.subOn || S.subNative;
    overlay.style.fontSize = Math.round(16 * (Number(S.subSize) / 100)) + "px";
    overlay.style.color = S.subColor || "#fff";
    overlay.style.background = S.subBg || "rgba(0,0,0,.75)";
    overlay.style.bottom = Number(S.subPos) + "%";
    tickCaptions();
  }

  function tickCaptions() {
    const overlay = $(".caption");
    if (!overlay || overlay.hidden || !vid) return;
    const tracks = vid.textTracks ? [...vid.textTracks] : [];
    const tr = tracks[subTrack];
    if (!tr || !tr.cues) {
      overlay.textContent = "";
      return;
    }
    const off = Number(S.subOffset) || 0;
    const t = vid.currentTime;
    let text = "";
    for (const c of tr.cues) {
      if (c.startTime + off <= t && t <= c.endTime + off) {
        text += (text ? "\n" : "") + c.text.replace(/<[^>]+>/g, "");
      }
    }
    if (overlay.textContent !== text) overlay.textContent = text;
  }

  function allCues() {
    const tracks = vid && vid.textTracks ? [...vid.textTracks] : [];
    const tr = tracks[subTrack] || tracks[0];
    return tr && tr.cues ? [...tr.cues] : [];
  }

  function searchSubs() {
    const q = (($("#subQ") || {}).value || "").trim().toLowerCase();
    const box = $("#subResults");
    if (!box) return;
    const cues = allCues();
    box.innerHTML = "";
    if (!q) {
      box.hidden = true;
      return;
    }
    const hits = cues.filter((c) => c.text.toLowerCase().includes(q)).slice(0, 80);
    box.hidden = false;
    if (!hits.length) {
      box.innerHTML = '<div class="item"><span class="n muted">kuch nahi mila</span></div>';
      return;
    }
    hits.forEach((c) => {
      const row = document.createElement("div");
      row.className = "item";
      row.replaceChildren(frag('<span class="t">' + fmt(c.startTime) + '</span><span class="n"></span>'));
      row.querySelector(".n").textContent = c.text.replace(/<[^>]+>/g, "");
      row.addEventListener("click", () => {
        if (vid) vid.currentTime = Math.max(0, c.startTime + (Number(S.subOffset) || 0));
      });
      box.appendChild(row);
    });
  }

  function copySubs() {
    const cues = allCues();
    if (!cues.length) return toast("Caption track nahi mila");
    const txt = cues.map((c) => "[" + fmt(c.startTime) + "] " + c.text.replace(/<[^>]+>/g, "")).join("\n");
    copy(txt);
  }

  function copy(txt) {
    try {
      navigator.clipboard.writeText(txt).then(
        () => toast("Copy ho gaya"),
        () => toast("Copy fail — permission nahi mili")
      );
    } catch (e) {
      toast("Copy fail");
    }
  }

  /* ---------------------------------------------------------------- view */
  function applyView() {
    if (!vid) return;
    const parts = [];
    if (view.mirror) parts.push("scaleX(-1)");
    if (view.zoom !== 1) parts.push("scale(" + view.zoom + ")");
    if (view.rot) parts.push("rotate(" + view.rot + "deg)");
    // site ka original inline style wapas, phir apna layer lagao
    if (viewOrig) vid.setAttribute("style", viewOrig);
    else vid.removeAttribute("style");
    if (parts.length) {
      vid.style.transform = parts.join(" ");
      vid.style.transformOrigin = "center center";
    }
    if (view.theatre) {
      vid.style.setProperty("position", "fixed", "important");
      vid.style.setProperty("inset", "0", "important");
      vid.style.setProperty("width", "100vw", "important");
      vid.style.setProperty("height", "100vh", "important");
      vid.style.setProperty("z-index", "2147482900", "important");
      vid.style.setProperty("object-fit", "contain", "important");
      vid.style.setProperty("background", "#000", "important");
    }
    const dim = $(".dim");
    if (dim) {
      if (view.dim) {
        const r = vid.getBoundingClientRect();
        dim.style.left = r.left + "px";
        dim.style.top = r.top + "px";
        dim.style.width = r.width + "px";
        dim.style.height = r.height + "px";
        dim.hidden = false;
      } else dim.hidden = true;
    }
    refresh();
  }
  function resetViewStyle() {
    if (!vid) return;
    if (viewOrig) vid.setAttribute("style", viewOrig);
    else vid.removeAttribute("style");
    const dim = $(".dim");
    if (dim) dim.hidden = true;
  }

  async function togglePiP() {
    if (!vid) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await vid.requestPictureInPicture();
    } catch (e) {
      toast("PiP is site par nahi chala: " + e.message);
    }
  }
  function toggleFs() {
    if (!vid) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else {
      const target = vid.parentElement || vid;
      (target.requestFullscreen ? target.requestFullscreen() : vid.requestFullscreen()).catch?.(() => {});
    }
  }

  /* ----------------------------------------------------------- nav/notes */
  function parseChapters() {
    const texts = [];
    const add = (t) => {
      if (t && t.length < 40000) texts.push(t);
    };
    const md = document.querySelector('meta[name="description"]');
    if (md) add(md.content);
    const og = document.querySelector('meta[property="og:description"]');
    if (og) add(og.content);
    document
      .querySelectorAll('[class*="description"],[id*="description"],#description,article,.article-body,[class*="caption"]')
      .forEach((n) => {
        if (n.innerText) add(n.innerText);
      });
    const out = [];
    const seen = new Set();
    const re = /(?:^|\n|\s)(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—:.)]?\s+([^\n]{2,90})/g;
    for (const t of texts) {
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(t))) {
        const sec = toSec(m[1]);
        const title = m[2].trim().replace(/\s+/g, " ").slice(0, 80);
        if (isNaN(sec) || !title || seen.has(sec)) continue;
        if (vid && vid.duration && sec > vid.duration) continue;
        seen.add(sec);
        out.push({ t: sec, title });
        if (out.length > 80) break;
      }
    }
    out.sort((a, b) => a.t - b.t);
    chapters = out;
    renderNav();
  }

  function renderNav() {
    const box = $("#chapList");
    const rInfo = $("#resumeInfo");
    if (rInfo) rInfo.textContent = "Resume: " + (V.time ? fmt(V.time) : "abhi set nahi");
    if (!box) return;
    box.innerHTML = "";
    const addRow = (t, label, sub) => {
      const row = document.createElement("div");
      row.className = "item";
      row.replaceChildren(frag('<span class="t">' + fmt(t) + '</span><span class="n"></span><span class="d"></span>'));
      row.querySelector(".n").textContent = label;
      row.querySelector(".d").textContent = sub || "";
      row.addEventListener("click", () => {
        if (vid) vid.currentTime = t;
      });
      box.appendChild(row);
    };
    (V.marks || []).forEach((m) => addRow(m.t, "★ " + m.name, "marker"));
    chapters.forEach((c) => addRow(c.t, c.title, "chapter"));
    if (!box.children.length) {
      box.innerHTML = '<div class="item"><span class="n muted">koi chapter ya marker nahi — "Chapters dhoondo" dabao ya marker add karo</span></div>';
    }
  }

  function renderNotes() {
    const box = $("#noteList");
    if (!box) return;
    box.innerHTML = "";
    if (!V.notes || !V.notes.length) {
      box.innerHTML = '<div class="item"><span class="n muted">abhi koi note nahi</span></div>';
      return;
    }
    [...V.notes]
      .sort((a, b) => a.t - b.t)
      .forEach((n, i) => {
        const row = document.createElement("div");
        row.className = "item";
        row.replaceChildren(frag('<span class="t">' + fmt(n.t) + '</span><span class="n"></span><span class="d">del</span>'));
        row.querySelector(".n").textContent = n.text;
        row.querySelector(".n").addEventListener("click", () => {
          if (vid) vid.currentTime = n.t;
        });
        row.querySelector(".d").addEventListener("click", (ev) => {
          ev.stopPropagation();
          V.notes.splice(i, 1);
          saveVideoData();
          renderNotes();
        });
        box.appendChild(row);
      });
  }

  function exportNotes(kind) {
    const title = (document.title || "video").slice(0, 60).replace(/[^\w\- ]+/g, "");
    const base = title.trim() || "video";
    if (kind === "json") {
      download(
        new Blob([JSON.stringify({ url: location.href, title: document.title, notes: V.notes, marks: V.marks }, null, 2)], {
          type: "application/json"
        }),
        base + "-notes.json"
      );
      return;
    }
    const lines = [];
    if (kind === "md") {
      lines.push("# " + (document.title || "Video notes"), "", location.href, "");
      (V.marks || []).forEach((m) => lines.push("- **" + fmt(m.t) + "** — ★ " + m.name));
      (V.notes || []).forEach((n) => lines.push("- **" + fmt(n.t) + "** — " + n.text));
    } else {
      lines.push(document.title || "Video notes", location.href, "");
      (V.marks || []).forEach((m) => lines.push("[" + fmt(m.t) + "] ★ " + m.name));
      (V.notes || []).forEach((n) => lines.push("[" + fmt(n.t) + "] " + n.text));
    }
    download(new Blob([lines.join("\n")], { type: "text/plain" }), base + "-notes." + (kind === "md" ? "md" : "txt"));
  }

  /* ---------------------------------------------------------------- util */
  function isCrossOriginMedia() {
    if (!vid) return true;
    try {
      const src = vid.currentSrc || vid.src || "";
      if (!/^https?:/i.test(src)) return true; // blob:/MSE — frames usually tainted
      return new URL(src).origin !== location.origin;
    } catch (e) {
      return true;
    }
  }

  function screenshot() {
    if (!vid) return;
    try {
      const c = document.createElement("canvas");
      c.width = vid.videoWidth || 1280;
      c.height = vid.videoHeight || 720;
      c.getContext("2d").drawImage(vid, 0, 0, c.width, c.height);
      c.toBlob((b) => {
        if (!b) return toast("Screenshot fail");
        download(b, "frame-" + fmt(vid.currentTime).replace(/:/g, "-") + ".png");
        toast("Screenshot save ho gaya");
      }, "image/png");
    } catch (e) {
      toast(
        isCrossOriginMedia()
          ? "Screenshot nahi ban sakta: is site par video doosre domain se aata hai, browser canvas block karta hai (CORS). Same-domain file par chalta hai."
          : "Screenshot fail: " + e.message,
        6000
      );
    }
  }

  function sourceList() {
    if (!vid) return [];
    const out = [];
    vid.querySelectorAll("source").forEach((s) => {
      if (s.src) out.push({ url: s.src, label: s.getAttribute("label") || s.getAttribute("title") || s.type || "source" });
    });
    if (vid.currentSrc && !out.some((o) => o.url === vid.currentSrc)) {
      out.unshift({ url: vid.currentSrc, label: "current" });
    }
    return out;
  }

  let qualityIdx = 0;
  let qualitySig = "";

  function buildQuality() {
    const sel = $("#quality");
    if (!sel) return;
    const list = sourceList();
    if (!list.length) {
      if (qualitySig !== "none") {
        qualitySig = "none";
        sel.innerHTML = "";
        const o = document.createElement("option");
        o.textContent = "stream (MSE) — badla nahi ja sakta";
        sel.appendChild(o);
      }
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    const sig = list.map((s) => s.url).join("|");
    if (sig !== qualitySig) {
      qualitySig = sig;
      sel.innerHTML = "";
      list.forEach((s, i) => {
        const o = document.createElement("option");
        o.value = String(i);
        o.textContent = s.label;
        sel.appendChild(o);
      });
    }
    if (qualityIdx >= list.length) qualityIdx = 0;
    if (sel.value !== String(qualityIdx)) sel.value = String(qualityIdx);
  }

  function setQuality(i) {
    if (!vid) return;
    const list = sourceList();
    const s = list[i];
    if (!s) return;
    qualityIdx = i;
    if (s.url === (vid.currentSrc || vid.src)) return;
    const t = vid.currentTime;
    const wasPlaying = !vid.paused;
    try {
      vid.src = s.url;
      vid.load();
      vid.addEventListener(
        "loadedmetadata",
        () => {
          try {
            vid.currentTime = t;
          } catch (e) {}
          if (wasPlaying) vid.play().catch(() => {});
        },
        { once: true }
      );
      toast("Source: " + s.label);
    } catch (e) {
      toast("Source badal nahi paya: " + e.message);
    }
  }

  function downloadSource() {
    if (!vid) return;
    const list = sourceList();
    const picked = list[qualityIdx] || list[0];
    const src = (picked && picked.url) || vid.currentSrc || vid.src || "";
    if (!/^https?:/i.test(src)) {
      return toast("Yeh stream (blob/MSE) hai — seedha download nahi ho sakta");
    }
    const a = document.createElement("a");
    a.href = src;
    a.download = (document.title || "video").slice(0, 50).replace(/[^\w\- ]+/g, "") + ".mp4";
    a.target = "_blank";
    a.rel = "noopener";
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    toast("Download shuru — file browser ke downloads me");
  }

  function renderClip() {
    const info = $("#clipInfo");
    const btn = $("#clipRecBtn");
    if (!info) return;
    const a = clip.a !== null ? fmt(clip.a) : "—";
    const b = clip.b !== null ? fmt(clip.b) : "—";
    info.textContent = "Clip: " + a + " → " + b + (clip.b !== null && clip.a !== null ? " (" + (clip.b - clip.a).toFixed(1) + "s)" : "");
    if (btn) btn.textContent = clip.rec ? "Stop recording" : "Clip record (WebM)";
  }

  function startClip() {
    if (!vid) return;
    if (clip.a === null || clip.b === null || clip.b <= clip.a) return toast("Pehle start aur end set karo");
    let stream;
    try {
      stream = vid.captureStream ? vid.captureStream() : vid.mozCaptureStream ? vid.mozCaptureStream() : null;
    } catch (e) {
      stream = null;
    }
    if (!stream) return toast("Is browser me captureStream available nahi");
    if (isCrossOriginMedia()) {
      toast("Dhyan: video doosre domain se hai — recording kaali aa sakti hai ya fail ho sakti hai", 5000);
    }
    const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
    try {
      clip.rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch (e) {
      return toast("Recorder start nahi hua: " + e.message);
    }
    clip.chunks = [];
    clip.rec.ondataavailable = (e) => {
      if (e.data && e.data.size) clip.chunks.push(e.data);
    };
    clip.rec.onstop = () => {
      const blob = new Blob(clip.chunks, { type: "video/webm" });
      download(blob, "clip-" + fmt(clip.a).replace(/:/g, "-") + ".webm");
      clip.rec = null;
      renderClip();
      toast("Clip save ho gaya");
    };
    vid.currentTime = clip.a;
    vid.play().catch(() => {});
    clip.rec.start(1000);
    renderClip();
    toast("Recording " + fmt(clip.a) + " se " + fmt(clip.b) + " tak");
  }

  function stopClip() {
    if (clip.rec && clip.rec.state !== "inactive") clip.rec.stop();
  }

  /* --------------------------------------------------------------- refresh */
  function updateTime() {
    if (!vid) return;
    const tCur = $("#tCur");
    const tDur = $("#tDur");
    const tLeft = $("#tLeft");
    const seek = $("#seek");
    if (tCur) tCur.textContent = fmt(vid.currentTime);
    if (tDur) tDur.textContent = "/ " + fmt(vid.duration || 0);
    if (tLeft) tLeft.textContent = "-" + fmt((vid.duration || 0) - vid.currentTime);
    if (seek && !seeking && vid.duration) seek.value = String(Math.round((vid.currentTime / vid.duration) * 1000));
  }

  function refresh() {
    if (!sh) return;
    const pb = $('[data-act="play"]');
    if (pb) pb.classList.toggle("on", !!(vid && !vid.paused));
    const lb = $('[data-act="loop"]');
    if (lb) lb.classList.toggle("on", !!(vid && vid.loop));
    const spd = $("#spd");
    if (spd && vid) {
      const r = String(vid.playbackRate);
      if ([...spd.options].some((o) => o.value === r)) spd.value = r;
    }
    syncVolumeUI();
    const bv = $("#boostVal");
    if (bv) bv.textContent = S.boost + "%";
    const bl = $("#balVal");
    if (bl) bl.textContent = Number(S.balance) === 0 ? "C" : (S.balance < 0 ? "L" : "R") + Math.abs(Math.round(S.balance * 100)) + "%";
    const boost = $("#boost");
    if (boost && document.activeElement !== boost) boost.value = String(S.boost);
    const bal = $("#bal");
    if (bal && document.activeElement !== bal) bal.value = String(S.balance);
    const sOn = $("#subToggleBtn");
    if (sOn) sOn.classList.toggle("on", !!S.subOn);
    const sNat = $("#subNativeBtn");
    if (sNat) sNat.classList.toggle("on", !!S.subNative);
    const sz = $("#subSize");
    if (sz) sz.value = String(S.subSize);
    const szv = $("#subSizeVal");
    if (szv) szv.textContent = S.subSize + "%";
    const sc = $("#subColor");
    if (sc) sc.value = S.subColor;
    const sb = $("#subBg");
    if (sb && document.activeElement !== sb) sb.value = S.subBg;
    const sp = $("#subPos");
    if (sp) sp.value = String(S.subPos);
    const spv = $("#subPosVal");
    if (spv) spv.textContent = S.subPos + "%";
    const so = $("#subOff");
    if (so) so.value = String(S.subOffset);
    const sov = $("#subOffVal");
    if (sov) sov.textContent = (S.subOffset > 0 ? "+" : "") + Number(S.subOffset).toFixed(1) + "s";
    const zm = $("#zoom");
    if (zm) zm.value = String(view.zoom);
    const zmv = $("#zoomVal");
    if (zmv) zmv.textContent = view.zoom.toFixed(2) + "x";
    const th = $('[data-act="theatre"]');
    if (th) th.classList.toggle("on", view.theatre);
    const dm = $('[data-act="dim"]');
    if (dm) dm.classList.toggle("on", view.dim);
    const mr = $('[data-act="mirror"]');
    if (mr) mr.classList.toggle("on", view.mirror);
    buildQuality();
    renderAB();
    renderClip();
    renderKeys();
    updateTime();
  }

  /* -------------------------------------------------- scrub preview thumb */
  let previewToken = 0;

  function ensurePreviewEl() {
    if (preview.el) return preview.el;
    const el = document.createElement("video");
    el.muted = true;
    el.preload = "auto";
    el.playsInline = true;
    el.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    el.addEventListener("seeked", drawPreview);
    el.addEventListener("error", () => {
      preview.ok = false;
      toast("Thumbnail preview is site par nahi chala");
    });
    document.documentElement.appendChild(el);
    preview.el = el;
    preview.canvas = $(".thumb");
    return el;
  }

  function drawPreview() {
    const c = preview.canvas || $(".thumb");
    if (!c || !preview.el || c.hidden) return;
    const w = 160;
    const h = Math.round((w * (preview.el.videoHeight || 9)) / (preview.el.videoWidth || 16)) || 90;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      c.style.width = w + "px";
      c.style.height = h + "px";
    }
    c.style.left = Math.round((preview.x || 0) - w / 2) + "px";
    c.style.top = Math.round((preview.y || 0) - h - 8) + "px";
    try {
      const g = c.getContext("2d");
      g.drawImage(preview.el, 0, 0, w, h);
    } catch (e) {
      preview.ok = false;
      c.hidden = true;
    }
  }

  function wireSeekPreview() {
    const seek = $("#seek");
    const c = $(".thumb");
    if (!seek || !c) return;
    seek.addEventListener("mousemove", (e) => {
      if (!vid || !vid.duration || !preview.ok) return;
      const el = ensurePreviewEl();
      const src = vid.currentSrc || vid.src;
      if (src && el.src !== src) el.src = src;
      const r = seek.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const t = frac * vid.duration;
      preview.x = e.clientX;
      preview.y = r.top;
      c.hidden = false;
      const token = ++previewToken;
      try {
        if (Math.abs(el.currentTime - t) > 0.05) el.currentTime = t;
      } catch (err) {}
      // agar frame already wahi hai to turant draw karo
      if (!el.seeking) drawPreview();
      setTimeout(() => {
        if (token === previewToken) drawPreview();
      }, 120);
    });
    seek.addEventListener("mouseleave", () => {
      c.hidden = true;
    });
  }

  function renderKeys() {
    const box = $("#keysList");
    if (!box) return;
    const labels = {
      togglePanel: "Panel on/off",
      playPause: "Play / pause",
      back10: "10s peeche",
      fwd10: "10s aage",
      frameBack: "1 frame peeche",
      frameFwd: "1 frame aage",
      speedDown: "Speed kam",
      speedUp: "Speed zyada",
      mute: "Mute",
      fullscreen: "Fullscreen",
      pip: "Picture-in-Picture",
      markA: "A point",
      markB: "B point",
      screenshot: "Screenshot",
      note: "Note add"
    };
    box.innerHTML = "";
    Object.keys(labels).forEach((k) => {
      const row = document.createElement("div");
      row.className = "item";
      row.innerHTML = '<span class="n"></span><span class="kbd"></span>';
      row.querySelector(".n").textContent = labels[k];
      row.querySelector(".kbd").textContent = S.shortcuts[k] || "—";
      box.appendChild(row);
    });
  }

  function togglePanel(open) {
    const p = $(".panel");
    if (!p) return;
    panelOpen = open === undefined ? p.hidden : !!open;
    p.hidden = !panelOpen;
    if (panelOpen) {
      refresh();
      buildTracks();
      applySubs();
    }
  }

  /* ------------------------------------------------------------ shortcuts */
  function comboMatch(e, combo) {
    if (!combo) return false;
    const parts = String(combo).toLowerCase().split("+");
    const key = parts.pop();
    const needAlt = parts.includes("alt");
    const needCtrl = parts.includes("ctrl") || parts.includes("control");
    const needShift = parts.includes("shift");
    const needMeta = parts.includes("meta") || parts.includes("cmd");
    if (e.altKey !== needAlt) return false;
    if (e.ctrlKey !== needCtrl) return false;
    if (e.metaKey !== needMeta) return false;
    if (needShift !== e.shiftKey && key.length > 1) return false;
    const k = (e.key || "").toLowerCase();
    return k === key || e.code.toLowerCase() === "key" + key;
  }

  function isTyping(e) {
    // shadow DOM ke andar ka event document par retarget hoke host div ban jaata hai,
    // isliye asli element composedPath se lo
    const path = e.composedPath ? e.composedPath() : [];
    const t = path[0] || e.target;
    if (!t || !t.tagName) return false;
    const tag = t.tagName.toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || !!t.isContentEditable;
  }

  function onKey(e) {
    if (isTyping(e)) return;
    const sc = S.shortcuts || {};
    const order = [
      "togglePanel",
      "playPause",
      "back10",
      "fwd10",
      "frameBack",
      "frameFwd",
      "speedDown",
      "speedUp",
      "mute",
      "fullscreen",
      "pip",
      "markA",
      "markB",
      "screenshot",
      "note"
    ];
    for (const name of order) {
      if (!comboMatch(e, sc[name])) continue;
      e.preventDefault();
      e.stopPropagation();
      switch (name) {
        case "togglePanel":
          togglePanel();
          break;
        case "playPause":
          togglePlay();
          break;
        case "back10":
          nudge(-10);
          break;
        case "fwd10":
          nudge(10);
          break;
        case "frameBack":
          stepFrame(-1);
          break;
        case "frameFwd":
          stepFrame(1);
          break;
        case "speedDown":
          setSpeed(Math.max(0.25, Math.round(((vid && vid.playbackRate) || 1) * 100 - 25) / 100));
          break;
        case "speedUp":
          setSpeed(Math.min(3, Math.round(((vid && vid.playbackRate) || 1) * 100 + 25) / 100));
          break;
        case "mute":
          if (vid) vid.muted = !vid.muted;
          syncVolumeUI();
          break;
        case "fullscreen":
          toggleFs();
          break;
        case "pip":
          togglePiP();
          break;
        case "markA":
          setAB("a");
          break;
        case "markB":
          setAB("b");
          break;
        case "screenshot":
          screenshot();
          break;
        case "note":
          togglePanel(true);
          tab = "notes";
          $$(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === "notes"));
          $$(".sec").forEach((s) => s.classList.toggle("on", s.dataset.sec === "notes"));
          const nt = $("#noteText");
          if (nt) nt.focus();
          break;
        default:
          break;
      }
      return;
    }
  }

  /* ----------------------------------------------------------------- loop */
  function tick(ts) {
    rafId = requestAnimationFrame(tick);
    if (ts - lastTick < 120) return;
    lastTick = ts;
    if (!vid) return;
    if (panelOpen) updateTime();
    if (S.subOn && !S.subNative) tickCaptions();
    if (view.dim) applyDimBox();
    if (ab.a !== null && ab.b !== null && vid.currentTime >= ab.b - 0.03) {
      vid.currentTime = ab.a;
    }
    if (clip.rec && clip.b !== null && vid.currentTime >= clip.b) stopClip();
    if (!vid.paused && Date.now() - lastSave > 5000) {
      lastSave = Date.now();
      V.time = vid.currentTime;
      saveVideoData();
    }
  }

  function applyDimBox() {
    const dim = $(".dim");
    if (!dim || dim.hidden || !vid) return;
    const r = vid.getBoundingClientRect();
    dim.style.left = r.left + "px";
    dim.style.top = r.top + "px";
    dim.style.width = r.width + "px";
    dim.style.height = r.height + "px";
  }

  /* ------------------------------------------------------------- observers */
  function watchVideos() {
    const tryAttach = () => {
      const v = findVideo();
      if (v && v !== vid) attach(v);
    };
    tryAttach();
    const mo = new MutationObserver(() => {
      clearTimeout(watchVideos._t);
      watchVideos._t = setTimeout(tryAttach, 700);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(tryAttach, 3000);
    window.addEventListener("resize", () => {
      if (view.dim) applyDimBox();
    });
  }

  /* ------------------------------------------------------------------ init */
  async function init() {
    await loadSettings();
    const siteOff = S.sites && S.sites[location.origin] === false;
    if (!S.enabled || siteOff) return;
    buildPanel();
    renderKeys();
    refresh();
    watchVideos();
    wireSeekPreview();
    document.addEventListener("keydown", onKey, true);
    requestAnimationFrame(tick);
    try {
      api.storage.onChanged.addListener((ch) => {
        if (!ch.settings) return;
        S = merge(clone(DEFAULTS), ch.settings.newValue || {});
        refresh();
        applyAudio();
        applySubs();
      });
    } catch (e) {}
    try {
      api.runtime.onMessage.addListener((msg, sender, reply) => {
        if (msg && msg.type === "vpa:toggle") {
          togglePanel();
          reply({ ok: true, open: panelOpen, videos: document.querySelectorAll("video").length });
        } else if (msg && msg.type === "vpa:status") {
          reply({ ok: true, videos: document.querySelectorAll("video").length, version: VERSION });
        }
        return true;
      });
    } catch (e) {}
  }

  init();
})();
