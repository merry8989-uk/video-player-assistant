/* ==========================================================================
   Video Player Assistant v2 — content script
   Icon-only controls that sit ON the video, gesture layer (seek / brightness /
   volume / speed), escalating fast-forward, fullscreen bar with exit + fit/fill.
   Non-AI, fully local: no network calls, no remote code.
   ========================================================================== */
(() => {
  "use strict";
  if (window.__VPA_ACTIVE__) return;
  window.__VPA_ACTIVE__ = true;

  const api = typeof browser !== "undefined" ? browser : chrome;
  const VERSION = "2.5.1";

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
    subPos: 12,
    subOffset: 0,
    subNative: false,
    gestures: true,
    brightness: 1,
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

  /* ---------------------------------------------------------------- icons */
  const ICON = {
    play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor" stroke="none"/>',
    back: '<path d="M11 6v12L3 12zM13 6h2v12h-2z" fill="currentColor" stroke="none"/>',
    fwd: '<path d="M13 6v12l8-6zM9 6h2v12H9z" fill="currentColor" stroke="none"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M17 9l5 6M22 9l-5 6"/>',
    brightness: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="5" rx="1" fill="currentColor" stroke="none"/>',
    fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    exit: '<path d="M6 6l12 12M18 6L6 18"/>',
    fit: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 10h8M8 14h8"/>',
    fill: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M3 15h18"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    subs: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 12h4M13 12h4M7 15h6"/>',
    notes: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13 6l4 4"/>',
    ab: '<path d="M6 7v10M18 7v10"/><path d="M6 12h12"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
    keys: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    speed: '<path d="M12 13l4-4"/><path d="M4 18a8 8 0 1 1 16 0"/>',
    frameBack: '<path d="M6 5v14M18 5l-8 7 8 7z"/>',
    frameFwd: '<path d="M18 5v14M6 5l8 7-8 7z"/>',
    loop: '<path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"/>',
    screenshot: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>',
    clip: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 10v4l4-2z" fill="currentColor" stroke="none"/>',
    download: '<path d="M12 4v11M7 12l5 5 5-5M5 20h14"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>'
  };
  const ic = (n) =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    (ICON[n] || "") +
    "</svg>";

  /* ---------------------------------------------------------------- state */
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let S = clone(DEFAULTS);
  let V = { time: 0, marks: [], notes: [] };
  let vkey = "";
  let vid = null;
  let host = null;
  let sh = null;
  let stage = null;
  let dock = null;
  let topbar = null;
  let hudEl = null;
  let sheet = null;
  let sheetOpen = false;
  let sheetTab = "speed";
  let chapters = [];
  let ab = { a: null, b: null };
  let clip = { a: null, b: null, rec: null, chunks: [] };
  let view = { fs: false, fit: "contain" };
  let viewOrig = "";
  let origFilter = "";
  let brightness = 1;
  let audioFx = { ac: null, src: null, gain: null, pan: null, node: null };
  let preview = { el: null, canvas: null, ok: true };
  let subTrack = -1;
  let lastSave = 0;
  let lastTick = 0;
  let rafId = 0;
  let resumed = false;
  let dockTimer = 0;
  let dockPinned = false;
  let hudTimer = 0;
  let ffIdx = 0;
  let ffHold = 0;
  let ffReset = 0;
  let vsliderEl = null;
  let audioOnly = false;
  let mini = { active: false, parent: null, next: null, el: null };

  const FF_STEPS = [5, 10, 20, 30, 50];

  const $ = (sel) => (sh ? sh.querySelector(sel) : null);
  const $$ = (sel) => (sh ? [...sh.querySelectorAll(sel)] : []);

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
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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
      const got = await api.storage.local.get("v:" + vkey);
      V = Object.assign({ time: 0, marks: [], notes: [] }, got["v:" + vkey] || {});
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
  function toast(msg, ms) {
    const el = $(".toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms || 3500);
  }
  function hud(text) {
    if (!hudEl) return;
    hudEl.innerHTML = "";
    hudEl.appendChild(frag(text));
    hudEl.classList.add("show");
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => hudEl.classList.remove("show"), 800);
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

  /* ------------------------------------------------------------------ CSS */
  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  .layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; }
  .stage { position: absolute; pointer-events: none; overflow: hidden; }
  .stage svg { width: 18px; height: 18px; display: block; }

  .dock {
    position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%) translateY(6px);
    display: flex; align-items: center; gap: 2px; padding: 5px 6px;
    background: rgba(12,14,20,.78); border: 1px solid rgba(255,255,255,.10);
    border-radius: 999px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    opacity: 0; visibility: hidden; transition: opacity .16s, transform .16s, visibility .16s;
    pointer-events: auto; white-space: nowrap;
  }
  .dock.show { opacity: 1; visibility: visible; transform: translateX(-50%) translateY(0); }
  .btn {
    width: 32px; height: 32px; display: grid; place-items: center; border: 0; padding: 0;
    background: transparent; color: #e8ecf3; border-radius: 50%; cursor: pointer;
    transition: background .12s, color .12s; user-select: none;
  }
  .btn:hover { background: rgba(255,255,255,.14); }
  .btn.on { color: #5b93ff; }
  .btn.big { width: 36px; height: 36px; }
  .btn.big svg { width: 20px; height: 20px; }
  .btn .lbl { font-size: 11px; font-weight: 700; letter-spacing: .2px; }
  .sep { width: 1px; height: 18px; background: rgba(255,255,255,.16); margin: 0 4px; }

  .topbar {
    position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center;
    justify-content: space-between; padding: 10px 12px;
    background: linear-gradient(rgba(0,0,0,.65), rgba(0,0,0,0));
    opacity: 0; visibility: hidden; transition: opacity .16s; pointer-events: auto;
  }
  .topbar.show { opacity: 1; visibility: visible; }
  .topbar .group { display: flex; gap: 6px; align-items: center; }
  .topbar .btn { background: rgba(12,14,20,.7); border: 1px solid rgba(255,255,255,.12); }

  .hud {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(.96);
    padding: 10px 16px; border-radius: 12px; background: rgba(0,0,0,.68); color: #fff;
    font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px;
    opacity: 0; transition: opacity .14s, transform .14s; pointer-events: none;
  }
  .hud.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  .hud svg { width: 20px; height: 20px; }

  .caption {
    position: absolute; left: 50%; transform: translateX(-50%); max-width: 86%;
    text-align: center; padding: 3px 9px; border-radius: 6px; line-height: 1.35;
    pointer-events: none; white-space: pre-wrap;
  }

  .sheet {
    position: absolute; right: 0; top: 0; bottom: 0; width: 300px; max-width: 92%;
    background: rgba(14,16,22,.97); color: #e8ecf3; border-left: 1px solid rgba(255,255,255,.08);
    transform: translateX(100%); transition: transform .18s ease; display: flex; flex-direction: column;
    pointer-events: auto; font-size: 12px;
  }
  .sheet.open { transform: translateX(0); }
  .sheet .tabs { display: flex; gap: 4px; padding: 8px; border-bottom: 1px solid rgba(255,255,255,.08); }
  .sheet .tabs .btn { width: 34px; height: 34px; border-radius: 9px; background: rgba(255,255,255,.05); }
  .sheet .tabs .btn.on { background: #2f6df6; color: #fff; }
  .sheet .body { padding: 10px 12px 16px; overflow-y: auto; flex: 1; }
  .sheet h4 { margin: 2px 0 8px; font-size: 11px; font-weight: 600; color: #9aa5b5; letter-spacing: .04em; text-transform: uppercase; }
  .row { display: flex; align-items: center; gap: 6px; margin: 7px 0; flex-wrap: wrap; }
  .row label { color: #9aa5b5; font-size: 11px; min-width: 58px; }
  .row .btn { width: 30px; height: 30px; border-radius: 8px; background: rgba(255,255,255,.06); }
  .row .btn.wide { width: auto; padding: 0 9px; border-radius: 8px; }
  .row .btn.on { background: #2f6df6; color: #fff; }
  input[type=range] { flex: 1; min-width: 70px; accent-color: #2f6df6; }
  input[type=text], input[type=number], select {
    background: #0b0e13; color: #e8ecf3; border: 1px solid #2b3242; border-radius: 7px;
    padding: 4px 6px; font-size: 11px; flex: 1; min-width: 0;
  }
  input[type=color] { width: 30px; height: 24px; background: none; border: 1px solid #2b3242; border-radius: 6px; padding: 0; }
  .val { min-width: 40px; text-align: right; color: #cbd5e2; font-variant-numeric: tabular-nums; font-size: 11px; }
  .list { max-height: 130px; overflow-y: auto; border: 1px solid rgba(255,255,255,.07); border-radius: 8px; }
  .item { display: flex; gap: 6px; align-items: center; padding: 5px 7px; border-bottom: 1px solid rgba(255,255,255,.05); cursor: pointer; }
  .item:last-child { border-bottom: 0; }
  .item:hover { background: rgba(255,255,255,.05); }
  .item .t { color: #6ea8ff; min-width: 40px; font-size: 10.5px; font-variant-numeric: tabular-nums; }
  .item .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .muted { color: #7c8798; font-size: 10.5px; line-height: 1.45; }
  .kbd { background: #1a1f2b; border: 1px solid #2b3242; border-radius: 4px; padding: 0 5px; font-size: 10px; color: #cbd5e2; }

  .vslider {
    position: absolute; bottom: 58px; width: 38px; padding: 8px 6px; border-radius: 12px;
    background: rgba(12,14,20,.86); border: 1px solid rgba(255,255,255,.12);
    display: none; flex-direction: column; align-items: center; gap: 6px; pointer-events: auto;
  }
  .vslider.show { display: flex; }
  .vslider input[type=range] { writing-mode: vertical-lr; direction: rtl; width: 22px; height: 110px; accent-color: #2f6df6; }
  .vslider .val { min-width: 0; text-align: center; font-size: 10.5px; }

  .toast {
    position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%) translateY(8px);
    background: #14171f; color: #e8ecf3; border: 1px solid rgba(255,255,255,.12); border-radius: 9px;
    padding: 8px 12px; font-size: 12px; opacity: 0; transition: opacity .15s, transform .15s;
    pointer-events: none; max-width: 80vw; z-index: 2147483002;
  }
  .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
  .dim { position: fixed; z-index: 2147482990; pointer-events: none; box-shadow: 0 0 0 9999px rgba(0,0,0,.78); }
  .thumb { position: fixed; z-index: 2147483003; border: 1px solid #444b5c; border-radius: 6px; background: #000; pointer-events: none; }
  .mini {
    position: fixed; right: 16px; bottom: 16px; width: min(380px, 46vw); aspect-ratio: 16 / 9;
    background: #000; border-radius: 12px; overflow: hidden; display: none; flex-direction: column;
    border: 1px solid rgba(255,255,255,.14); box-shadow: 0 16px 44px rgba(0,0,0,.6);
    pointer-events: auto; z-index: 2147483004;
  }
  .mini.show { display: flex; }
  .mini.dragging { opacity: .94; }
  .mini-bar {
    height: 26px; flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between;
    padding: 0 4px 0 10px; background: rgba(12,14,20,.92); cursor: move; touch-action: none; user-select: none;
  }
  .mini-title { font-size: 11px; color: #9aa5b5; letter-spacing: .02em; }
  .mini-close { width: 22px; height: 22px; }
  .mini-close svg { width: 13px; height: 13px; }
  .mini-video { flex: 1 1 auto; min-height: 0; background: #000; overflow: hidden; }
  .mini video { width: 100% !important; height: 100% !important; display: block; }
  .mini-play {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    width: 48px; height: 48px; border-radius: 50%; background: rgba(0,0,0,.55);
    border: 1px solid rgba(255,255,255,.22); color: #fff; z-index: 3;
  }
  .mini-play svg { width: 22px; height: 22px; }
  .mini-handle {
    position: absolute; right: 0; bottom: 0; width: 20px; height: 20px; z-index: 3;
    cursor: nwse-resize; touch-action: none;
    background: linear-gradient(135deg, transparent 50%, rgba(255,255,255,.38) 50%);
  }
  .stage.mini-mode .dock, .stage.mini-mode .topbar { display: none !important; }
  .audiopill {
    position: fixed; right: 16px; bottom: 16px; z-index: 2147483005; display: none; align-items: center; gap: 8px;
    max-width: 320px; padding: 8px 10px; border-radius: 999px; background: rgba(12,14,20,.92);
    border: 1px solid rgba(255,255,255,.14); color: #e8ecf3; font-size: 12px; pointer-events: auto;
    box-shadow: 0 10px 30px rgba(0,0,0,.5);
  }
  .audiopill.show { display: flex; }
  .audioph {
    position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 6px; pointer-events: none;
    background: radial-gradient(circle at 50% 45%, #1b2333 0%, #0b0e14 70%); color: #e8ecf3;
    text-align: center; padding: 10px;
  }
  .audioph[hidden] { display: none !important; }
  .audioph svg { width: 34px; height: 34px; color: #5b93ff; }
  .audioph .aph-btn {
    pointer-events: auto; margin-top: 8px; display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 12px; border-radius: 999px; border: 1px solid rgba(255,255,255,.2);
    background: rgba(255,255,255,.08); color: #e8ecf3; cursor: pointer; font-size: 12px;
  }
  .audioph .aph-btn:hover { background: rgba(255,255,255,.16); }
  .audioph .aph-btn svg { width: 15px; height: 15px; color: #e8ecf3; }
  .audioph .aph-title { font-size: 14px; font-weight: 600; max-width: 80%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .audioph .aph-sub { font-size: 11px; color: #9aa5b5; }
  .audiopill svg { width: 18px; height: 18px; }
  .audiopill .ap-title { max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #cbd5e2; }
  `;

  /* ------------------------------------------------------------------ UI */
  function buildUI() {
    host = document.createElement("div");
    host.id = "vpa-root";
    host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483000;pointer-events:none;";
    sh = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS;
    sh.appendChild(style);

    const wrap = document.createElement("div");
    wrap.appendChild(
      frag(`
      <div class="layer">
        <div class="stage">
          <div class="topbar">
            <div class="group">
              <button class="btn" data-act="exitFs" title="Fullscreen se bahar (Esc)">${ic("exit")}</button>
            </div>
            <div class="group">
              <button class="btn" data-act="fitToggle" id="fitBtn" title="Fit / Fill">${ic("fit")}</button>
              <button class="btn" data-act="pip" title="Picture-in-Picture (p)">${ic("pip")}</button>
            </div>
          </div>
          <div class="audioph" hidden>
            <span>${ic("headphones")}</span>
            <span class="aph-title" id="aphTitle"></span>
            <span class="aph-sub">Sirf audio chal raha hai</span>
            <button class="aph-btn" data-act="apClose">${ic("play")} Video wapas dikhao</button>
          </div>
          <div class="hud"></div>
          <div class="caption" hidden></div>
          <div class="dock">
            <button class="btn" data-act="bw" data-hold="1" title="Peeche (hold karo: 5-10-20-30-50s)">${ic("back")}</button>
            <button class="btn big" data-act="play" title="Play / Pause (k)">${ic("play")}</button>
            <button class="btn" data-act="ff" data-hold="1" title="Aage (hold karo: 5-10-20-30-50s)">${ic("fwd")}</button>
            <span class="sep"></span>
            <button class="btn" data-act="speed" title="Speed"><span class="lbl" id="spdLbl">1x</span></button>
            <button class="btn" data-act="vol" title="Volume (video par upar/neeche swipe bhi karo)">${ic("volume")}</button>
            <button class="btn" data-act="bright" title="Brightness (video par swipe)">${ic("brightness")}</button>
            <button class="btn" data-act="audioOnly" id="aoBtn" title="Sirf audio chalao (video chhupao)">${ic("headphones")}</button>
            <span class="sep"></span>
            <button class="btn" data-act="pip" title="Picture-in-Picture (p)">${ic("pip")}</button>
            <button class="btn" data-act="fs" title="Fullscreen (f)">${ic("fullscreen")}</button>
            <button class="btn" data-act="sheet" title="Settings">${ic("settings")}</button>
          </div>
          <div class="vslider" id="vslider"></div>
        </div>

        <div class="audiopill">
          <span class="ap-ic">${ic("headphones")}</span>
          <span class="ap-title" id="apTitle"></span>
          <button class="btn" data-act="apPlay" title="Play / Pause">${ic("pause")}</button>
          <button class="btn" data-act="apClose" title="Video wapas dikhao">${ic("close")}</button>
        </div>

        <div class="sheet">
          <div class="tabs">
            <button class="btn" data-tab="speed" title="Speed / A-B">${ic("speed")}</button>
            <button class="btn" data-tab="subs" title="Subtitles">${ic("subs")}</button>
            <button class="btn" data-tab="notes" title="Notes">${ic("notes")}</button>
            <button class="btn" data-tab="more" title="More tools">${ic("more")}</button>
            <button class="btn" data-tab="dl" title="Download">${ic("download")}</button>
            <button class="btn" data-tab="keys" title="Shortcuts">${ic("keys")}</button>
            <button class="btn" data-act="closeSheet" title="Band karo" style="margin-left:auto">${ic("close")}</button>
          </div>
          <div class="body">
            <section data-sec="speed">
              <h4>Speed</h4>
              <div class="row" id="speedRow"></div>
              <div class="row"><label>Custom</label><input type="number" id="spdCustom" min="0.1" max="4" step="0.05"><button class="btn wide" data-act="speedApply" title="Lagao">${ic("check")}</button></div>
              <div class="row">
                <button class="btn" data-act="frameB" title="Ek frame peeche">${ic("frameBack")}</button>
                <button class="btn" data-act="frameF" title="Ek frame aage">${ic("frameFwd")}</button>
                <button class="btn" data-act="loop" title="Loop">${ic("loop")}</button>
                <button class="btn" data-act="abA" title="A point (a)"><span class="lbl">A</span></button>
                <button class="btn" data-act="abB" title="B point (b)"><span class="lbl">B</span></button>
                <button class="btn" data-act="abClear" title="A-B clear">${ic("close")}</button>
              </div>
              <div class="row"><span class="muted" id="abInfo">A-B band</span></div>
              <div class="row"><span class="muted" id="tCur">0:00</span><span class="muted" id="tDur">/ 0:00</span><span class="muted" id="tLeft">-0:00</span></div>
            </section>

            <section data-sec="subs" hidden>
              <h4>Subtitles</h4>
              <div class="row">
                <button class="btn" data-act="subToggle" id="subToggleBtn" title="Custom captions">${ic("subs")}</button>
                <button class="btn" data-act="subNative" id="subNativeBtn" title="Native captions">${ic("check")}</button>
                <select id="subTrack"></select>
              </div>
              <div class="row"><label>Size</label><input type="range" id="subSize" min="60" max="220" step="5"><span class="val" id="subSizeVal">100%</span></div>
              <div class="row"><label>Colour</label><input type="color" id="subColor"><input type="text" id="subBg" placeholder="bg"></div>
              <div class="row"><label>Pos</label><input type="range" id="subPos" min="2" max="60" step="1"><span class="val" id="subPosVal">12%</span></div>
              <div class="row"><label>Sync</label><input type="range" id="subOff" min="-10" max="10" step="0.1"><span class="val" id="subOffVal">0s</span></div>
              <div class="row"><input type="text" id="subQ" placeholder="caption search"><button class="btn" data-act="subSearch" title="Search">${ic("more")}</button><button class="btn" data-act="subCopy" title="Copy all">${ic("notes")}</button></div>
              <div class="list" id="subResults" hidden></div>
            </section>

            <section data-sec="notes" hidden>
              <h4>Notes</h4>
              <div class="row"><input type="text" id="noteText" placeholder="note likho..."><button class="btn" data-act="noteAdd" title="Add">${ic("add")}</button></div>
              <div class="list" id="noteList"></div>
              <div class="row">
                <button class="btn wide" data-act="noteTxt" title="Export TXT">TXT</button>
                <button class="btn wide" data-act="noteMd" title="Export MD">MD</button>
                <button class="btn wide" data-act="noteJson" title="Export JSON">JSON</button>
              </div>
              <h4 style="margin-top:14px">Markers</h4>
              <div class="row"><input type="text" id="markName" placeholder="marker"><button class="btn" data-act="markAdd" title="Marker add">${ic("add")}</button></div>
              <div class="list" id="chapList"></div>
              <div class="row"><button class="btn" data-act="chapReload" title="Chapters dhoondo">${ic("loop")}</button><button class="btn" data-act="tsCopy" title="Timestamp link copy">${ic("download")}</button></div>
            </section>

            <section data-sec="more" hidden>
              <h4>Tools</h4>
              <div class="row">
                <button class="btn" data-act="shot" title="Screenshot PNG">${ic("screenshot")}</button>
                <button class="btn" data-act="dl" title="Video download">${ic("download")}</button>
                <button class="btn" data-act="clipA" title="Clip start = yaha">${ic("clip")}</button>
                <button class="btn" data-act="clipB" title="Clip end = yaha">${ic("check")}</button>
                <button class="btn" data-act="clipRec" id="clipRecBtn" title="Clip record">${ic("speed")}</button>
              </div>
              <div class="row"><span class="muted" id="clipInfo">Clip: —</span></div>
              <div class="row"><label>Quality</label><select id="quality"></select></div>
              <div class="row"><button class="btn" data-act="gestures" id="gestBtn" title="Gestures on/off">${ic("brightness")}</button><span class="muted">Gestures</span></div>
              <div class="row"><span class="muted" id="resumeInfo">Resume: —</span><button class="btn" data-act="resumeClear" title="Resume clear">${ic("trash")}</button></div>
            </section>

            <section data-sec="dl" hidden>
              <h4>Download</h4>
              <div class="row">
                <button class="btn" data-act="dlCurrent" title="Is video ko download karo">${ic("download")}</button>
                <button class="btn" data-act="dlRefresh" title="List refresh">${ic("loop")}</button>
                <button class="btn" data-act="dlAudio" title="Audio me download karo">${ic("volume")}</button>
                <span class="muted" id="dlInfo">—</span>
              </div>
              <div class="list" id="mediaList"></div>
              <h4 style="margin-top:14px">Page images</h4>
              <div class="row">
                <button class="btn" data-act="dlImgScan" title="Page ke images dhoondo">${ic("screenshot")}</button>
                <button class="btn" data-act="dlImagesAll" title="Sab images download karo">${ic("download")}</button>
                <span class="muted" id="imgInfo">—</span>
              </div>
              <div class="list" id="imgList"></div>
            </section>

            <section data-sec="keys" hidden>
              <h4>Shortcuts</h4>
              <div class="list" id="keysList"></div>
            </section>
          </div>
        </div>

        <div class="toast"></div>
        <div class="dim" hidden></div>
        <canvas class="thumb" hidden></canvas>
      </div>`)
    );
    while (wrap.firstChild) sh.appendChild(wrap.firstChild);

    stage = $(".stage");
    dock = $(".dock");
    topbar = $(".topbar");
    hudEl = $(".hud");
    sheet = $(".sheet");

    // speed preset buttons
    const row = $("#speedRow");
    [0.5, 0.75, 1, 1.25, 1.5, 2, 3].forEach((v) => {
      const b = document.createElement("button");
      b.className = "btn wide";
      b.dataset.act = "speedSet";
      b.dataset.v = String(v);
      b.textContent = v + "x";
      row.appendChild(b);
    });

    sh.addEventListener("click", onClick, true);
    sh.addEventListener("input", onInput, true);
    sh.addEventListener("change", onInput, true);
    sh.addEventListener("pointerdown", onHoldDown, true);
    sh.addEventListener("pointerup", onHoldUp, true);
    sh.addEventListener("pointercancel", onHoldUp, true);
    sh.addEventListener("pointerleave", onHoldUp, true);

    document.documentElement.appendChild(host);
  }

  /* ------------------------------------------------------------- actions */
  function onClick(e) {
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) {
      sheetTab = tabBtn.dataset.tab;
      $$(".tabs [data-tab]").forEach((b) => b.classList.toggle("on", b === tabBtn));
      $$(".sheet section").forEach((s) => (s.hidden = s.dataset.sec !== sheetTab));
      refresh();
      if (sheetTab === "dl") {
        loadMedia();
        renderPageImages();
      }
      return;
    }
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    const map = {
      play: () => togglePlay(),
      ff: () => ffNudge(1),
      bw: () => ffNudge(-1),
      speed: () => cycleSpeed(),
      speedSet: () => setSpeed(Number(btn.dataset.v)),
      speedApply: () => {
        const v = Number($("#spdCustom").value);
        if (v > 0.05 && v <= 4) setSpeed(v);
      },
      frameB: () => stepFrame(-1),
      frameF: () => stepFrame(1),
      loop: () => {
        if (!vid) return;
        vid.loop = !vid.loop;
        toast(vid.loop ? "Loop on" : "Loop off");
      },
      abA: () => setAB("a"),
      abB: () => setAB("b"),
      abClear: () => {
        ab = { a: null, b: null };
        renderAB();
      },
      vol: () => openVSlider("vol"),
      bright: () => openVSlider("bright"),
      pip: () => togglePiP(),
      fs: () => (view.fs ? exitFs() : enterFs()),
      exitFs: () => exitFs(),
      fitToggle: () => {
        view.fit = view.fit === "contain" ? "cover" : "contain";
        applyFsLayout();
        toast(view.fit === "contain" ? "Fit" : "Fill");
      },
      sheet: () => toggleSheet(),
      closeSheet: () => toggleSheet(false),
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
      noteAdd: () => addNote(),
      noteTxt: () => exportNotes("txt"),
      noteMd: () => exportNotes("md"),
      noteJson: () => exportNotes("json"),
      markAdd: () => addMark(),
      chapReload: () => {
        parseChapters();
        toast(chapters.length + " chapters");
      },
      tsCopy: () => {
        if (!vid) return;
        const u = new URL(location.href);
        u.searchParams.set("t", Math.floor(vid.currentTime) + "s");
        copy(u.toString());
      },
      shot: () => screenshot(),
      dl: () => downloadSource(),
      clipA: () => {
        if (vid) clip.a = vid.currentTime;
        renderClip();
      },
      clipB: () => {
        if (vid) clip.b = vid.currentTime;
        renderClip();
      },
      clipRec: () => (clip.rec ? stopClip() : startClip()),
      audioOnly: () => toggleAudioOnly(),
      apPlay: () => togglePlay(),
      apClose: () => toggleAudioOnly(false),
      gestures: () => {
        S.gestures = !S.gestures;
        saveSettings();
        refresh();
        toast(S.gestures ? "Gestures on" : "Gestures off");
      },
      dlCurrent: () => downloadCurrent(),
      dlRefresh: () => loadMedia(),
      dlAudio: () => downloadAudio(),
      dlImgScan: () => renderPageImages(),
      dlImagesAll: () => downloadAllImages(),
      resumeClear: () => {
        V.time = 0;
        saveVideoData();
        refresh();
        toast("Resume clear");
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
    if (!vid) return;
    const id = el.id;
    const num = Number(el.value);
    switch (id) {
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
      case "subOff":
        S.subOffset = num;
        saveSettings();
        applySubs();
        refresh();
        break;
      case "quality":
        setQuality(num);
        break;
      case "vslider":
        if (el.dataset.kind === "vol") {
          vid.muted = false;
          vid.volume = clamp(num, 0, 1);
          hud(ic("volume") + "<span>" + Math.round(vid.volume * 100) + "%</span>");
        } else {
          setBrightness(num);
        }
        break;
      default:
        break;
    }
  }

  /* -------------------------------------------- hold: escalating ff / bw */
  function onHoldDown(e) {
    const btn = e.target.closest("[data-hold]");
    if (!btn || !vid) return;
    const dir = btn.dataset.act === "ff" ? 1 : -1;
    ffNudge(dir);
    clearInterval(ffHold);
    ffHold = setInterval(() => ffNudge(dir), 520);
  }
  function onHoldUp() {
    clearInterval(ffHold);
    ffHold = 0;
  }
  function ffNudge(dir) {
    if (!vid) return;
    const step = FF_STEPS[Math.min(ffIdx, FF_STEPS.length - 1)];
    vid.currentTime = clamp(vid.currentTime + dir * step, 0, vid.duration || 1e9);
    hud(ic(dir > 0 ? "fwd" : "back") + "<span>" + (dir > 0 ? "+" : "-") + step + "s</span>");
    ffIdx++;
    clearTimeout(ffReset);
    ffReset = setTimeout(() => (ffIdx = 0), 1200);
  }

  /* ------------------------------------------------------- vertical slider */
  function openVSlider(kind) {
    const box = $("#vslider");
    if (!box || !vid) return;
    if (box.classList.contains("show") && box.dataset.kind === kind) {
      box.classList.remove("show");
      return;
    }
    box.dataset.kind = kind;
    box.innerHTML = "";
    const val = document.createElement("span");
    val.className = "val";
    const r = document.createElement("input");
    r.type = "range";
    r.id = "vslider";
    r.dataset.kind = kind;
    if (kind === "vol") {
      r.min = "0";
      r.max = "1";
      r.step = "0.01";
      r.value = String(vid.volume);
      val.textContent = Math.round(vid.volume * 100) + "%";
    } else {
      r.min = "0.2";
      r.max = "2.5";
      r.step = "0.05";
      r.value = String(brightness);
      val.textContent = Math.round(brightness * 100) + "%";
    }
    r.addEventListener("input", () => {
      const v = Number(r.value);
      if (kind === "vol") {
        vid.muted = false;
        vid.volume = v;
        val.textContent = Math.round(v * 100) + "%";
      } else {
        setBrightness(v);
        val.textContent = Math.round(v * 100) + "%";
      }
    });
    box.appendChild(r);
    box.appendChild(val);
    const rect = stage.getBoundingClientRect();
    const btn = $(`[data-act="${kind === "vol" ? "vol" : "bright"}"]`);
    const br = btn ? btn.getBoundingClientRect() : { left: rect.left + 40, width: 0 };
    box.style.left = Math.max(6, Math.min(rect.width - 44, br.left - rect.left - 3)) + "px";
    box.classList.add("show");
  }

  /* ------------------------------------------------------------ brightness */
  function setBrightness(v) {
    brightness = clamp(v, 0.2, 2.5);
    if (!vid) return;
    vid.style.filter = (origFilter ? origFilter + " " : "") + "brightness(" + brightness.toFixed(2) + ")";
  }
  function resetBrightness() {
    brightness = 1;
    if (vid) vid.style.filter = origFilter || "";
  }

  /* ---------------------------------------------------------------- video */
  function findVideo() {
    const all = [];
    const walk = (root) => {
      root.querySelectorAll("video").forEach((v) => all.push(v));
      root.querySelectorAll("*").forEach((el) => {
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    };
    try {
      walk(document);
    } catch (e) {}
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
    origFilter = v.style.filter || "";
    brightness = 1;
    resumed = false;
    ab = { a: null, b: null };
    clip = { a: null, b: null, rec: null, chunks: [] };
    view = { fs: false, fit: "contain" };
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
    v.addEventListener("pause", onPauseBg);
    try {
      v.playbackRate = S.speed || 1;
    } catch (e) {}
    if (S.brightness && S.brightness !== 1) setBrightness(S.brightness);
    applySubs();
    parseChapters();
    if (audioOnly) applyAudioOnly();
    refresh();
  }

  function detach() {
    if (!vid) return;
    vid.removeEventListener("loadedmetadata", onMeta);
    vid.removeEventListener("play", onPlay);
    vid.removeEventListener("pause", refresh);
    vid.removeEventListener("ratechange", refresh);
    vid.removeEventListener("volumechange", refresh);
    vid.removeEventListener("texttrackchange", applySubs);
    vid.removeEventListener("pause", onPauseBg);
    vid.style.removeProperty("opacity");
    vid.style.removeProperty("pointer-events");
    resetFsLayout();
    resetBrightness();
    if (audioFx.gain) audioFx.gain.gain.value = 1;
    if (audioFx.pan) audioFx.pan.pan.value = 0;
    vid = null;
  }

  function onMeta() {
    updateTime();
    applyResume();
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
      toast("Resume " + fmt(t));
    }
    const u = new URL(location.href);
    const tp = u.searchParams.get("t") || u.searchParams.get("start") || (u.hash.match(/t=(\d+)/) || [])[1];
    if (tp) {
      const sec = toSec(String(tp).replace(/s$/, ""));
      if (!isNaN(sec) && sec > 0 && Math.abs(vid.currentTime - sec) > 2) vid.currentTime = sec;
    }
    resumed = true;
  }

  /* ------------------------------------------------------------ transport */
  function togglePlay() {
    if (!vid) return;
    if (vid.paused) vid.play().catch(() => toast("Play block hua — page par click karo"));
    else vid.pause();
    refresh();
  }
  function nudge(d) {
    if (!vid) return;
    vid.currentTime = clamp(vid.currentTime + d, 0, vid.duration || 1e9);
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
    vid.playbackRate = clamp(v, 0.05, 4);
    S.speed = vid.playbackRate;
    saveSettings();
    refresh();
    hud(ic("speed") + "<span>" + vid.playbackRate + "x</span>");
  }
  function cycleSpeed() {
    const list = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
    const cur = vid ? vid.playbackRate : 1;
    let i = list.findIndex((v) => Math.abs(v - cur) < 0.01);
    i = (i + 1) % list.length;
    setSpeed(list[i]);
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
    if (ab.a !== null && ab.b !== null) info.textContent = "A-B: " + fmt(ab.a) + " → " + fmt(ab.b);
    else if (ab.a !== null) info.textContent = "A: " + fmt(ab.a);
    else info.textContent = "A-B band";
  }

  /* ---------------------------------------------------------------- audio */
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
      toast("Audio FX available nahi");
      return false;
    }
  }
  function applyAudio() {
    if (!vid) return;
    const wantFx = Number(S.boost) > 100 || Number(S.balance) !== 0;
    if (wantFx) {
      if (!ensureAudio()) return;
      if (audioFx.gain) audioFx.gain.gain.value = Math.max(1, Number(S.boost) / 100);
      if (audioFx.pan) audioFx.pan.pan.value = clamp(Number(S.balance), -1, 1);
    } else if (audioFx.gain) {
      audioFx.gain.gain.value = 1;
      if (audioFx.pan) audioFx.pan.pan.value = 0;
    }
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
        o.textContent = "—";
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
        else {
          subTrack = 0;
          sel.value = "0";
        }
      }
    }
    if (subTrack < 0 && tracks.length) subTrack = 0;
    tracks.forEach((t, i) => {
      try {
        if (S.subNative) t.mode = i === subTrack ? "showing" : "disabled";
        else if (S.subOn) t.mode = i === subTrack ? "hidden" : "disabled";
        else t.mode = "disabled";
      } catch (e) {}
    });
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
      if (c.startTime + off <= t && t <= c.endTime + off) text += (text ? "\n" : "") + c.text.replace(/<[^>]+>/g, "");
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
    box.innerHTML = "";
    if (!q) {
      box.hidden = true;
      return;
    }
    const hits = allCues().filter((c) => c.text.toLowerCase().includes(q)).slice(0, 60);
    box.hidden = false;
    if (!hits.length) {
      box.appendChild(frag('<div class="item"><span class="n muted">—</span></div>'));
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
    copy(cues.map((c) => "[" + fmt(c.startTime) + "] " + c.text.replace(/<[^>]+>/g, "")).join("\n"));
  }

  /* ------------------------------------------------------------ fullscreen */
  function enterFs() {
    if (!vid) return;
    view.fs = true;
    applyFsLayout();
    try {
      const p = document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
    showDock(true);
  }
  function exitFs() {
    view.fs = false;
    if (document.fullscreenElement) {
      try {
        document.exitFullscreen();
      } catch (e) {}
    }
    resetFsLayout();
  }
  function applyFsLayout() {
    if (!vid || !view.fs) return;
    vid.style.setProperty("position", "fixed", "important");
    vid.style.setProperty("inset", "0", "important");
    vid.style.setProperty("width", "100vw", "important");
    vid.style.setProperty("height", "100vh", "important");
    vid.style.setProperty("z-index", "2147482000", "important");
    vid.style.setProperty("object-fit", view.fit, "important");
    vid.style.setProperty("background", "#000", "important");
    vid.style.setProperty("transform", "none", "important");
    topbar.classList.add("show");
  }
  function resetFsLayout() {
    if (!vid) return;
    if (viewOrig) vid.setAttribute("style", viewOrig);
    else vid.removeAttribute("style");
    if (origFilter) vid.style.filter = origFilter;
    if (brightness !== 1) setBrightness(brightness);
    topbar.classList.remove("show");
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && view.fs) {
      view.fs = false;
      resetFsLayout();
    }
  });

  /* ------------------------------------------------------------------ PiP */
  function toggleMini() {
    if (!vid) return;
    if (mini.active) {
      restoreMini();
      return;
    }
    if (!mini.el) {
      const el = document.createElement("div");
      el.className = "mini";
      el.appendChild(
        frag(
          '<div class="mini-bar"><span class="mini-title">Mini player</span>' +
            '<button class="btn mini-close" title="Band karo">' + ic("close") + "</button></div>" +
            '<div class="mini-video"></div>' +
            '<button class="btn mini-play" title="Play / Pause">' + ic("play") + "</button>" +
            '<div class="mini-handle" title="Resize"></div>'
        )
      );
      el.querySelector(".mini-close").addEventListener("click", restoreMini);
      el.querySelector(".mini-play").addEventListener("click", togglePlay);
      wireMiniDrag(el);
      $(".layer").appendChild(el);
      mini.el = el;
    }
    mini.parent = vid.parentNode;
    mini.next = vid.nextSibling;
    mini.active = true;
    mini.el.classList.add("show");
    mini.el.querySelector(".mini-video").appendChild(vid);
    vid.style.setProperty("width", "100%", "important");
    vid.style.setProperty("height", "100%", "important");
    vid.style.setProperty("position", "static", "important");
    vid.style.setProperty("inset", "auto", "important");
    vid.style.setProperty("z-index", "auto", "important");
    vid.style.setProperty("object-fit", "contain", "important");
    vid.style.setProperty("background", "#000", "important");
    vid.style.setProperty("transform", "none", "important");
    showDock(false);
    lastRect = "";
    toast("Mini player");
  }

  function wireMiniDrag(el) {
    const bar = el.querySelector(".mini-bar");
    const handle = el.querySelector(".mini-handle");
    let st = null;
    const start = (e, mode) => {
      if (e.button !== 0) return;
      const r = el.getBoundingClientRect();
      st = { mode, x0: e.clientX, y0: e.clientY, left: r.left, top: r.top, w: r.width, h: r.height };
      el.classList.add("dragging");
      e.preventDefault();
      e.stopPropagation();
    };
    bar.addEventListener("pointerdown", (e) => start(e, "move"));
    handle.addEventListener("pointerdown", (e) => start(e, "size"));
    window.addEventListener(
      "pointermove",
      (e) => {
        if (!st) return;
        if (st.mode === "move") {
          const nx = clamp(st.left + (e.clientX - st.x0), -st.w + 90, window.innerWidth - 90);
          const ny = clamp(st.top + (e.clientY - st.y0), 0, window.innerHeight - 40);
          el.style.left = nx + "px";
          el.style.top = ny + "px";
          el.style.right = "auto";
          el.style.bottom = "auto";
        } else {
          const nw = clamp(st.w + (e.clientX - st.x0), 200, window.innerWidth - 16);
          const nh = clamp(st.h + (e.clientY - st.y0), 112, window.innerHeight - 16);
          el.style.width = nw + "px";
          el.style.height = nh + "px";
          el.style.aspectRatio = "auto";
        }
        lastRect = "";
      },
      true
    );
    window.addEventListener(
      "pointerup",
      () => {
        if (!st) return;
        st = null;
        el.classList.remove("dragging");
      },
      true
    );
  }

  function restoreMini() {
    if (!mini.active) return;
    mini.active = false;
    if (mini.el) mini.el.classList.remove("show");
    if (vid && mini.parent) {
      if (mini.next && mini.next.parentNode === mini.parent) mini.parent.insertBefore(vid, mini.next);
      else mini.parent.appendChild(vid);
    }
    if (vid) {
      if (viewOrig) vid.setAttribute("style", viewOrig);
      else vid.removeAttribute("style");
      if (origFilter) vid.style.filter = origFilter;
      if (brightness !== 1) setBrightness(brightness);
    }
    lastRect = "";
  }

  async function togglePiP() {
    if (!vid) return;
    if (mini.active) {
      restoreMini();
      return;
    }
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      // Firefox for Android / purane browser me yeh API hi nahi hoti
      if (typeof vid.requestPictureInPicture !== "function") {
        toggleMini();
        return;
      }
      try {
        vid.disablePictureInPicture = false;
      } catch (e) {}
      vid.removeAttribute("disablepictureinpicture");
      await vid.requestPictureInPicture();
    } catch (e) {
      // API hai par browser ne refuse kiya (DRM / gesture / policy) -> apna mini window
      if (e && e.name === "NotSupportedError") {
        toggleMini();
        return;
      }
      toast("PiP nahi chala: " + (e && e.message ? e.message : e));
    }
  }

  /* ------------------------------------------------------------ nav/notes */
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
      .querySelectorAll('[class*="description"],[id*="description"],#description,article,.article-body')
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
    if (rInfo) rInfo.textContent = "Resume: " + (V.time ? fmt(V.time) : "—");
    if (!box) return;
    box.innerHTML = "";
    const addRow = (t, label) => {
      const row = document.createElement("div");
      row.className = "item";
      row.replaceChildren(frag('<span class="t">' + fmt(t) + '</span><span class="n"></span>'));
      row.querySelector(".n").textContent = label;
      row.addEventListener("click", () => {
        if (vid) vid.currentTime = t;
      });
      box.appendChild(row);
    };
    (V.marks || []).forEach((m) => addRow(m.t, "★ " + m.name));
    chapters.forEach((c) => addRow(c.t, c.title));
    if (!box.children.length) box.appendChild(frag('<div class="item"><span class="n muted">—</span></div>'));
  }
  function addMark() {
    if (!vid) return;
    const inp = $("#markName");
    const name = (inp && inp.value.trim()) || "Marker";
    V.marks.push({ t: Math.floor(vid.currentTime), name });
    if (inp) inp.value = "";
    saveVideoData();
    renderNav();
  }
  function renderNotes() {
    const box = $("#noteList");
    if (!box) return;
    box.innerHTML = "";
    if (!V.notes || !V.notes.length) {
      box.appendChild(frag('<div class="item"><span class="n muted">—</span></div>'));
      return;
    }
    [...V.notes]
      .sort((a, b) => a.t - b.t)
      .forEach((n, i) => {
        const row = document.createElement("div");
        row.className = "item";
        row.replaceChildren(frag('<span class="t">' + fmt(n.t) + '</span><span class="n"></span>'));
        row.querySelector(".n").textContent = n.text;
        row.querySelector(".n").addEventListener("click", () => {
          if (vid) vid.currentTime = n.t;
        });
        row.addEventListener("contextmenu", (ev) => {
          ev.preventDefault();
          V.notes.splice(i, 1);
          saveVideoData();
          renderNotes();
        });
        box.appendChild(row);
      });
  }
  function addNote() {
    if (!vid) return;
    const inp = $("#noteText");
    const txt = (inp.value || "").trim();
    if (!txt) return;
    V.notes.push({ t: Math.floor(vid.currentTime), text: txt });
    inp.value = "";
    saveVideoData();
    renderNotes();
    toast("Note " + fmt(vid.currentTime));
  }
  function exportNotes(kind) {
    const base = ((document.title || "video").slice(0, 60).replace(/[^\w\- ]+/g, "") || "video").trim();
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

  /* ------------------------------------------------------------ download */
  let mediaItems = [];
  let pageImages = [];

  function fmtSize(n) {
    if (!n) return "";
    if (n > 1048576) return (n / 1048576).toFixed(1) + " MB";
    if (n > 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  }
  function shortUrl(u) {
    try {
      const x = new URL(u);
      const f = decodeURIComponent(x.pathname.split("/").filter(Boolean).pop() || "");
      return (f || x.hostname).slice(0, 46);
    } catch (e) {
      return u.slice(0, 46);
    }
  }
  function safeName(url, fallback) {
    try {
      const u = new URL(url);
      const base = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
      const clean = base.replace(/[^\w.\-]+/g, "_").slice(0, 80);
      if (clean && /\.[a-z0-9]{2,5}$/i.test(clean)) return clean;
    } catch (e) {}
    return fallback;
  }

  async function loadMedia() {
    try {
      const r = await api.runtime.sendMessage({ type: "vpa:media" });
      mediaItems = (r && r.items) || [];
    } catch (e) {
      mediaItems = [];
    }
    renderMedia();
  }

  function renderMedia() {
    const box = $("#mediaList");
    if (!box) return;
    box.innerHTML = "";
    const info = $("#dlInfo");
    const vids = mediaItems.filter((x) => x.kind === "video" || x.kind === "hls" || x.kind === "dash");
    if (info) info.textContent = vids.length ? vids.length + " video" : "—";
    if (!mediaItems.length) {
      box.appendChild(frag('<div class="item"><span class="n muted">Video chalao, phir list bhar jaayegi</span></div>'));
      return;
    }
    mediaItems.forEach((it) => {
      const row = document.createElement("div");
      row.className = "item";
      row.replaceChildren(frag('<span class="t">' + it.kind + '</span><span class="n"></span>'));
      row.querySelector(".n").textContent = shortUrl(it.url) + (it.size ? " · " + fmtSize(it.size) : "");
      row.title = it.url;
      row.addEventListener("click", () => downloadItem(it));
      box.appendChild(row);
    });
  }

  async function downloadItem(it) {
    try {
      if (it.kind === "hls") {
        toast("HLS download — segments jud rahe hai");
        const r = await api.runtime.sendMessage({ type: "vpa:hls", url: it.url, filename: safeName(it.url, "video.ts") });
        if (r && r.ok) toast("Save: " + r.filename + (r.bytes ? " (" + fmtSize(r.bytes) + ")" : ""));
        else toast("HLS fail: " + ((r && r.error) || "unknown"));
        return;
      }
      if (it.kind === "dash") {
        toast("DASH (mpd) stream — abhi support nahi");
        return;
      }
      const r = await api.runtime.sendMessage({ type: "vpa:dl", url: it.url, filename: safeName(it.url, "file") });
      if (r && r.ok) toast("Download: " + (r.filename || ""));
      else toast("Download fail: " + ((r && r.error) || "unknown"));
    } catch (e) {
      toast("Download fail: " + e.message);
    }
  }

  function downloadCurrent() {
    if (!vid) return;
    const src = vid.currentSrc || vid.src || "";
    if (/^https?:/i.test(src)) {
      downloadItem({ url: src, kind: "video" });
      return;
    }
    const pick = mediaItems.find((x) => x.kind === "video" || x.kind === "hls");
    if (pick) downloadItem(pick);
    else toast("Stream ka URL nahi mila — video thoda chalao, phir refresh karo");
  }

  async function downloadAudio() {
    if (!vid) return toast("Koi video nahi mila");
    // 1. pehle se sniff hua audio file (m4a/mp3)
    const a = mediaItems.find((x) => x.kind === "audio");
    if (a) return downloadItem(a);

    // 2. HLS ka audio playlist
    const h = mediaItems.find((x) => x.kind === "hls");
    if (h) {
      try {
        const info = await api.runtime.sendMessage({ type: "vpa:hls-info", url: h.url });
        if (info && info.ok) {
          const audioUrl = info.audio && info.audio.length ? info.audio[0].url : (info.variants || []).find((v) => v.audioOnly) ? (info.variants || []).find((v) => v.audioOnly).url : null;
          if (audioUrl) {
            toast("Audio playlist mil gayi — download ho raha hai");
            const r = await api.runtime.sendMessage({ type: "vpa:hls", url: audioUrl, filename: safeName(audioUrl, "audio.m4a"), audio: true });
            if (r && r.ok) toast("Save: " + r.filename + (r.bytes ? " (" + fmtSize(r.bytes) + ")" : ""));
            else toast("Audio fail: " + ((r && r.error) || "unknown"));
            return;
          }
        }
      } catch (e) {}
    }

    // 3. fallback: video ke audio track ko real time me record karo
    return recordAudioFromVideo();
  }

  let audioRec = null;

  function recordAudioFromVideo() {
    if (!vid) return;
    if (audioRec) {
      if (audioRec.state !== "inactive") audioRec.stop();
      audioRec = null;
      return;
    }
    let stream;
    try {
      stream = vid.captureStream ? vid.captureStream() : vid.mozCaptureStream ? vid.mozCaptureStream() : null;
    } catch (e) {
      stream = null;
    }
    if (!stream) return toast("captureStream available nahi");
    const tracks = stream.getAudioTracks();
    if (!tracks.length) return toast("Is video me audio track nahi mila");
    const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"];
    const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
    let rec;
    try {
      rec = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime } : undefined);
    } catch (e) {
      return toast("Recorder start nahi hua");
    }
    const chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime || "audio/webm" });
      download(blob, ((document.title || "audio").slice(0, 50).replace(/[^\w\- ]+/g, "") || "audio").trim() + ".webm");
      audioRec = null;
      toast("Audio save ho gaya");
    };
    audioRec = rec;
    rec.start(1000);
    vid.play().catch(() => {});
    toast("Audio record ho raha hai — video chalne do (dobara dabao to rukega)", 5000);
    vid.addEventListener("ended", () => {
      if (audioRec && audioRec.state !== "inactive") audioRec.stop();
    }, { once: true });
  }

  function collectPageImages() {
    const out = new Set();
    document.querySelectorAll("img").forEach((img) => {
      const src = img.currentSrc || img.src;
      if (src && /^https?:/i.test(src)) out.add(src);
      const ss = img.getAttribute("srcset");
      if (ss) {
        ss.split(",").forEach((p) => {
          const u = p.trim().split(/\s+/)[0];
          if (/^https?:/i.test(u)) out.add(u);
        });
      }
    });
    document.querySelectorAll("picture source").forEach((s) => {
      const ss = s.getAttribute("srcset");
      if (ss) {
        ss.split(",").forEach((p) => {
          const u = p.trim().split(/\s+/)[0];
          if (/^https?:/i.test(u)) out.add(u);
        });
      }
    });
    return [...out];
  }

  function renderPageImages() {
    const sniffed = mediaItems.filter((x) => x.kind === "image").map((x) => x.url);
    pageImages = [...new Set([...collectPageImages(), ...sniffed])].slice(0, 150);
    const box = $("#imgList");
    if (!box) return;
    box.innerHTML = "";
    const info = $("#imgInfo");
    if (info) info.textContent = pageImages.length + " image";
    if (!pageImages.length) {
      box.appendChild(frag('<div class="item"><span class="n muted">—</span></div>'));
      return;
    }
    pageImages.forEach((u) => {
      const row = document.createElement("div");
      row.className = "item";
      row.replaceChildren(frag('<span class="t">img</span><span class="n"></span>'));
      row.querySelector(".n").textContent = shortUrl(u);
      row.title = u;
      row.addEventListener("click", () => downloadItem({ url: u, kind: "image" }));
      box.appendChild(row);
    });
  }

  function downloadAllImages() {
    if (!pageImages.length) renderPageImages();
    if (!pageImages.length) return toast("Koi image nahi mili");
    pageImages.slice(0, 30).forEach((u, i) => setTimeout(() => downloadItem({ url: u, kind: "image" }), i * 300));
    toast(pageImages.length + " images download ho rahi hai");
  }

  /* ------------------------------------------------------------ audio only */
  function toggleAudioOnly(on) {
    audioOnly = on === undefined ? !audioOnly : !!on;
    applyAudioOnly();
  }

  function applyAudioOnly() {
    const pill = $(".audiopill");
    if (!vid || !pill) return;
    const ph = $(".audioph");
    if (audioOnly) {
      vid.style.setProperty("opacity", "0", "important");
      vid.style.setProperty("pointer-events", "none", "important");
      pill.classList.add("show");
      const t = $("#apTitle");
      if (t) t.textContent = document.title || "Audio";
      const pt = $("#aphTitle");
      if (pt) pt.textContent = document.title || "Audio";
      if (ph) ph.hidden = false;
      vid.play().catch(() => {});
      toast("Sirf audio chal raha hai — video chhupa diya");
    } else {
      vid.style.removeProperty("opacity");
      vid.style.removeProperty("pointer-events");
      pill.classList.remove("show");
      if (ph) ph.hidden = true;
      toast("Video wapas dikh gaya");
    }
    refresh();
  }

  function onPauseBg() {
    // audio-only me tab background me ho aur site pause kar de to wapas chala do
    if (!audioOnly || !document.hidden || !vid) return;
    setTimeout(() => {
      try {
        if (audioOnly && vid && vid.paused && document.hidden) vid.play().catch(() => {});
      } catch (e) {}
    }, 400);
  }

  /* ---------------------------------------------------------------- util */
  function isCrossOriginMedia() {
    if (!vid) return true;
    try {
      const src = vid.currentSrc || vid.src || "";
      if (!/^https?:/i.test(src)) return true;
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
        toast("Screenshot save");
      }, "image/png");
    } catch (e) {
      toast(isCrossOriginMedia() ? "Screenshot block: video doosre domain se hai (CORS)" : "Screenshot fail: " + e.message);
    }
  }
  function sourceList() {
    if (!vid) return [];
    const out = [];
    vid.querySelectorAll("source").forEach((s) => {
      if (s.src) out.push({ url: s.src, label: s.getAttribute("label") || s.getAttribute("title") || s.type || "source" });
    });
    if (vid.currentSrc && !out.some((o) => o.url === vid.currentSrc)) out.unshift({ url: vid.currentSrc, label: "current" });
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
        o.textContent = "—";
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
      toast("Source badal nahi paya");
    }
  }
  function downloadSource() {
    if (!vid) return;
    const list = sourceList();
    const picked = list[qualityIdx] || list[0];
    const src = (picked && picked.url) || vid.currentSrc || vid.src || "";
    if (!/^https?:/i.test(src)) return toast("Stream (blob/MSE) — download nahi ho sakta");
    const a = document.createElement("a");
    a.href = src;
    a.download = (document.title || "video").slice(0, 50).replace(/[^\w\- ]+/g, "") + ".mp4";
    a.target = "_blank";
    a.rel = "noopener";
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
  }
  function renderClip() {
    const info = $("#clipInfo");
    const btn = $("#clipRecBtn");
    if (!info) return;
    info.textContent =
      "Clip: " + (clip.a !== null ? fmt(clip.a) : "—") + " → " + (clip.b !== null ? fmt(clip.b) : "—");
    if (btn) btn.classList.toggle("on", !!clip.rec);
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
    if (!stream) return toast("captureStream available nahi");
    if (isCrossOriginMedia()) toast("Cross-origin video — recording kaali aa sakti hai");
    const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
    try {
      clip.rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch (e) {
      return toast("Recorder start nahi hua");
    }
    clip.chunks = [];
    clip.rec.ondataavailable = (e) => {
      if (e.data && e.data.size) clip.chunks.push(e.data);
    };
    clip.rec.onstop = () => {
      download(new Blob(clip.chunks, { type: "video/webm" }), "clip-" + fmt(clip.a).replace(/:/g, "-") + ".webm");
      clip.rec = null;
      renderClip();
      toast("Clip save");
    };
    vid.currentTime = clip.a;
    vid.play().catch(() => {});
    clip.rec.start(1000);
    renderClip();
  }
  function stopClip() {
    if (clip.rec && clip.rec.state !== "inactive") clip.rec.stop();
  }

  /* -------------------------------------------------------------- refresh */
  function updateTime() {
    if (!vid) return;
    const tCur = $("#tCur");
    const tDur = $("#tDur");
    const tLeft = $("#tLeft");
    if (tCur) tCur.textContent = fmt(vid.currentTime);
    if (tDur) tDur.textContent = "/ " + fmt(vid.duration || 0);
    if (tLeft) tLeft.textContent = "-" + fmt((vid.duration || 0) - vid.currentTime);
  }

  function refresh() {
    if (!sh) return;
    const pb = $('[data-act="play"]');
    if (pb) pb.replaceChildren(frag(ic(vid && !vid.paused ? "pause" : "play")));
    const spdLbl = $("#spdLbl");
    if (spdLbl && vid) spdLbl.textContent = Number(vid.playbackRate.toFixed(2)) + "x";
    const lb = $('[data-act="loop"]');
    if (lb) lb.classList.toggle("on", !!(vid && vid.loop));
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
    const gb = $("#gestBtn");
    if (gb) gb.classList.toggle("on", !!S.gestures);
    const ao = $("#aoBtn");
    if (ao) ao.classList.toggle("on", audioOnly);
    const ap = $('[data-act="apPlay"]');
    if (ap && vid) {
      const want = vid.paused ? "play" : "pause";
      if (ap.dataset.state !== want) {
        ap.dataset.state = want;
        ap.replaceChildren(frag(ic(want)));
      }
    }
    const apt = $("#apTitle");
    if (apt && audioOnly) apt.textContent = document.title || "Audio";
    const aph = $("#aphTitle");
    if (aph && audioOnly) aph.textContent = document.title || "Audio";
    buildQuality();
    renderAB();
    renderClip();
    renderKeys();
    updateTime();
  }

  function renderKeys() {
    const box = $("#keysList");
    if (!box) return;
    const labels = {
      togglePanel: "Panel",
      playPause: "Play / pause",
      back10: "10s peeche",
      fwd10: "10s aage",
      frameBack: "1 frame peeche",
      frameFwd: "1 frame aage",
      speedDown: "Speed kam",
      speedUp: "Speed zyada",
      mute: "Mute",
      fullscreen: "Fullscreen",
      pip: "PiP",
      markA: "A point",
      markB: "B point",
      screenshot: "Screenshot",
      note: "Note"
    };
    box.innerHTML = "";
    Object.keys(labels).forEach((k) => {
      const row = document.createElement("div");
      row.className = "item";
      row.replaceChildren(frag('<span class="n"></span><span class="kbd"></span>'));
      row.querySelector(".n").textContent = labels[k];
      row.querySelector(".kbd").textContent = S.shortcuts[k] || "—";
      box.appendChild(row);
    });
  }

  function toggleSheet(open) {
    sheetOpen = open === undefined ? !sheetOpen : !!open;
    sheet.classList.toggle("open", sheetOpen);
    if (sheetOpen) {
      refresh();
      applySubs();
      showDock(true);
    }
  }

  /* ------------------------------------------------------------- placement */
  let lastRect = "";
  function placeStage() {
    if (!vid || !stage) return;
    if (mini.active && mini.el) {
      const mr = mini.el.getBoundingClientRect();
      stage.classList.add("mini-mode");
      stage.style.display = "block";
      stage.style.left = mr.left + "px";
      stage.style.top = mr.top + "px";
      stage.style.width = mr.width + "px";
      stage.style.height = mr.height + "px";
      lastRect = "";
      return;
    }
    stage.classList.remove("mini-mode");
    const r = vid.getBoundingClientRect();
    const w = view.fs ? window.innerWidth : r.width;
    const h = view.fs ? window.innerHeight : r.height;
    const x = view.fs ? 0 : r.left;
    const y = view.fs ? 0 : r.top;
    if (w < 80 || h < 60) {
      stage.style.display = "none";
      return;
    }
    const visible = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
    stage.style.display = visible ? "block" : "none";
    if (!visible) return;
    const key = [x | 0, y | 0, w | 0, h | 0].join(",");
    if (key === lastRect) return;
    lastRect = key;
    stage.style.left = x + "px";
    stage.style.top = y + "px";
    stage.style.width = w + "px";
    stage.style.height = h + "px";
  }

  function showDock(on) {
    if (!dock) return;
    if (on) {
      dock.classList.add("show");
      if (view.fs) topbar.classList.add("show");
      clearTimeout(dockTimer);
      dockTimer = setTimeout(() => {
        if (dockPinned || sheetOpen || !vid || vid.paused) return;
        dock.classList.remove("show");
        if (view.fs) topbar.classList.remove("show");
      }, 2600);
    } else {
      dock.classList.remove("show");
      if (view.fs) topbar.classList.remove("show");
    }
  }

  /* ------------------------------------------------------------- gestures */
  let g = null;
  let lastTap = 0;
  let lastTapX = 0;

  function pointerInVideo(e) {
    if (!vid) return false;
    const r = vid.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  function inOurUI(e) {
    // mini ke andar video par gestures chalne chahiye — sirf buttons/bar/handle block kare
    return e.composedPath().some(
      (n) =>
        n &&
        n.classList &&
        (n.classList.contains("btn") ||
          n.classList.contains("mini-bar") ||
          n.classList.contains("mini-handle") ||
          n.classList.contains("mini-play") ||
          n.classList.contains("dock") ||
          n.classList.contains("topbar") ||
          n.classList.contains("sheet") ||
          n.classList.contains("vslider"))
    );
  }
  function isSiteControl(e) {
    const t = e.target;
    if (!t || !t.closest) return false;
    if (t.closest("button,a,input,select,textarea,[role=button]")) return true;
    if (vid && vid.controls) {
      const r = vid.getBoundingClientRect();
      if (e.clientY > r.bottom - 52) return true;
    }
    return false;
  }

  function onPointerDown(e) {
    if (!S.gestures || !vid || e.button !== 0) return;
    if (inOurUI(e) || !pointerInVideo(e) || isSiteControl(e)) return;
    const r = vid.getBoundingClientRect();
    g = {
      x0: e.clientX,
      y0: e.clientY,
      t0: performance.now(),
      rect: r,
      mode: null,
      startTime: vid.currentTime,
      startVol: vid.volume,
      startBright: brightness,
      targetTime: vid.currentTime,
      lp: 0,
      speedBefore: vid.playbackRate
    };
    clearTimeout(g.lp);
    g.lp = setTimeout(() => {
      if (!g || g.mode) return;
      g.mode = "speed";
      vid.playbackRate = 2;
      hud(ic("speed") + "<span>2x</span>");
    }, 520);
    showDock(true);
  }

  function onPointerMove(e) {
    if (!g) {
      if (vid && pointerInVideo(e) && !inOurUI(e)) showDock(true);
      return;
    }
    if (!vid) return;
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (!g.mode) {
      if (Math.hypot(dx, dy) < 14) return;
      clearTimeout(g.lp);
      const r = g.rect;
      if (Math.abs(dx) > Math.abs(dy)) g.mode = "seek";
      else g.mode = e.clientX < r.left + r.width / 2 ? "bright" : "vol";
    }
    e.preventDefault();
    if (g.mode === "seek") {
      const dur = vid.duration || 0;
      const span = Math.min(120, Math.max(20, dur * 0.4));
      const delta = (dx / g.rect.width) * span;
      g.targetTime = clamp(g.startTime + delta, 0, dur || 1e9);
      const sign = delta >= 0 ? "+" : "-";
      hud(
        ic(delta >= 0 ? "fwd" : "back") +
          "<span>" +
          sign +
          Math.abs(Math.round(delta)) +
          "s · " +
          fmt(g.targetTime) +
          "</span>"
      );
    } else if (g.mode === "bright") {
      const v = clamp(g.startBright - (dy / g.rect.height) * 1.6, 0.2, 2.5);
      setBrightness(v);
      hud(ic("brightness") + "<span>" + Math.round(v * 100) + "%</span>");
    } else if (g.mode === "vol") {
      const v = clamp(g.startVol - (dy / g.rect.height) * 1.3, 0, 1);
      vid.muted = false;
      vid.volume = v;
      hud(ic("volume") + "<span>" + Math.round(v * 100) + "%</span>");
    }
  }

  function onPointerUp(e) {
    if (!g) return;
    clearTimeout(g.lp);
    const gs = g;
    g = null;
    if (!vid) return;
    if (gs.mode === "seek") {
      vid.currentTime = gs.targetTime;
      return;
    }
    if (gs.mode === "speed") {
      vid.playbackRate = gs.speedBefore;
      return;
    }
    if (gs.mode) return;
    const dt = performance.now() - gs.t0;
    if (dt > 400) return;
    const now = performance.now();
    if (now - lastTap < 340 && Math.abs(e.clientX - lastTapX) < 60) {
      lastTap = 0;
      const r = gs.rect;
      const dir = e.clientX < r.left + r.width / 2 ? -1 : 1;
      const step = 10;
      vid.currentTime = clamp(vid.currentTime + dir * step, 0, vid.duration || 1e9);
      hud(ic(dir > 0 ? "fwd" : "back") + "<span>" + (dir > 0 ? "+" : "-") + step + "s</span>");
    } else {
      lastTap = now;
      lastTapX = e.clientX;
      showDock(true);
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
    return k === key || (e.code || "").toLowerCase() === "key" + key;
  }
  function isTyping(e) {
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
          toggleSheet();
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
          break;
        case "fullscreen":
          view.fs ? exitFs() : enterFs();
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
          toggleSheet(true);
          sheetTab = "notes";
          $$(".tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === "notes"));
          $$(".sheet section").forEach((s) => (s.hidden = s.dataset.sec !== "notes"));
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
    if (ts - lastTick < 100) return;
    lastTick = ts;
    if (!vid) return;
    placeStage();
    if (sheetOpen) updateTime();
    if (S.subOn && !S.subNative) tickCaptions();
    if (ab.a !== null && ab.b !== null && vid.currentTime >= ab.b - 0.03) vid.currentTime = ab.a;
    if (clip.rec && clip.b !== null && vid.currentTime >= clip.b) stopClip();
    if (!vid.paused && Date.now() - lastSave > 5000) {
      lastSave = Date.now();
      V.time = vid.currentTime;
      saveVideoData();
    }
    const pb = $('[data-act="play"]');
    if (pb && vid) {
      const want = vid.paused ? "play" : "pause";
      if (pb.dataset.state !== want) {
        pb.dataset.state = want;
        pb.replaceChildren(frag(ic(want)));
      }
    }
    const mp = $(".mini-play");
    if (mp && vid) {
      // jo action hoga wahi icon: paused -> play, playing -> pause
      const want = vid.paused ? "play" : "pause";
      if (mp.dataset.state !== want) {
        mp.dataset.state = want;
        mp.replaceChildren(frag(ic(want)));
      }
    }
  }

  /* ------------------------------------------------------------- watchers */
  function watchVideos() {
    const tryAttach = () => {
      try {
        const v = findVideo();
        if (v && v !== vid) attach(v);
      } catch (err) {
        console.warn("VPA attach error", err);
      }
    };
    tryAttach();
    const mo = new MutationObserver(() => {
      clearTimeout(watchVideos._t);
      watchVideos._t = setTimeout(tryAttach, 700);
    });
    try {
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    setInterval(tryAttach, 2500);
    window.addEventListener("resize", () => (lastRect = ""));
    window.addEventListener("scroll", () => (lastRect = ""), true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointercancel", () => (g = null), true);
  }

  /* ------------------------------------------------------------------ init */
  async function init() {
    await loadSettings();
    const siteOff = S.sites && S.sites[location.origin] === false;
    if (!S.enabled || siteOff) return;
    buildUI();
    refresh();
    watchVideos();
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
          toggleSheet();
          reply({ ok: true, open: sheetOpen, videos: document.querySelectorAll("video").length });
        } else if (msg && msg.type === "vpa:status") {
          reply({ ok: true, videos: document.querySelectorAll("video").length, version: VERSION });
        } else if (msg && msg.type === "vpa:progress") {
          toast(msg.text, 3000);
        }
        return true;
      });
    } catch (e) {}
  }

  init();
})();
