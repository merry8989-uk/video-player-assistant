/* Video Player Assistant — background script (v2.1.0)
   - default settings
   - media sniffer: webRequest se har tab ke video/audio/HLS/image URLs pakadta hai
   - download: downloads API se file save, aur HLS (.m3u8) ke segments jodkar ek file banata hai
   Koi analytics nahi, koi third-party server nahi. */

const api = typeof browser !== "undefined" ? browser : chrome;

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

api.runtime.onInstalled.addListener(async () => {
  const got = await api.storage.local.get("settings");
  if (!got.settings) await api.storage.local.set({ settings: DEFAULTS });
});

/* ====================================================== media sniffer */

const mediaByTab = new Map(); // tabId -> [{url, kind, size, ts}]
const MAX_ITEMS = 250;
const MAX_IMAGES = 120;

function kindOf(url, contentType) {
  const ct = (contentType || "").toLowerCase();
  if (ct.startsWith("video/")) return "video";
  if (ct.startsWith("audio/")) return "audio";
  if (ct.startsWith("image/")) return "image";
  if (ct.includes("mpegurl")) return "hls";
  if (ct.includes("dash+xml")) return "dash";
  const u = url.split(/[?#]/)[0].toLowerCase();
  if (/\.m3u8$/.test(u)) return "hls";
  if (/\.mpd$/.test(u)) return "dash";
  if (/\.(mp4|webm|mkv|mov|m4v|flv|3gp|ogv)$/.test(u)) return "video";
  if (/\.(m4a|mp3|aac|ogg|opus|flac|wav)$/.test(u)) return "audio";
  if (/\.(jpg|jpeg|png|webp|gif|avif|bmp)$/.test(u)) return "image";
  return null;
}

function pushItem(tabId, item) {
  let list = mediaByTab.get(tabId);
  if (!list) {
    list = [];
    mediaByTab.set(tabId, list);
  }
  if (list.some((x) => x.url === item.url)) return;
  list.push(item);
  if (list.length > MAX_ITEMS) list.shift();
}

if (api.webRequest && api.webRequest.onResponseStarted) {
  api.webRequest.onResponseStarted.addListener(
    (d) => {
      try {
        if (d.tabId < 0) return;
        let ct = "";
        let size = 0;
        for (const h of d.responseHeaders || []) {
          const n = h.name.toLowerCase();
          if (n === "content-type") ct = h.value || "";
          if (n === "content-length") size = parseInt(h.value, 10) || 0;
        }
        if (d.type === "main_frame") {
          mediaByTab.set(d.tabId, []);
          return;
        }
        const kind = kindOf(d.url, ct);
        if (!kind) return;
        if (kind === "image") {
          const list = mediaByTab.get(d.tabId) || [];
          if (list.filter((x) => x.kind === "image").length >= MAX_IMAGES) return;
        }
        if (d.url.startsWith("data:") || d.url.startsWith("blob:")) return;
        pushItem(d.tabId, { url: d.url, kind, size, ts: Date.now() });
      } catch (e) {}
    },
    { urls: ["<all_urls>"] },
    ["responseHeaders"]
  );
}

api.tabs.onRemoved.addListener((id) => mediaByTab.delete(id));

/* ========================================================== download */

function safeName(url, fallback) {
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
    const clean = base.replace(/[^\w.\-]+/g, "_").slice(0, 80);
    if (clean && /\.[a-z0-9]{2,5}$/i.test(clean)) return clean;
  } catch (e) {}
  return fallback;
}

async function directDownload(url, filename) {
  const name = filename || safeName(url, "video.mp4");
  const id = await api.downloads.download({ url, filename: name, saveAs: false });
  return { ok: true, id, filename: name };
}

function hexToBytes(hex) {
  const s = hex.length % 2 ? "0" + hex : hex;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}

const MAX_HLS_BYTES = 600 * 1024 * 1024;

async function fetchText(url) {
  const r = await fetch(url, { credentials: "include" });
  if (!r.ok) throw new Error("playlist HTTP " + r.status);
  return r.text();
}

async function downloadHls(url, filename) {
  let base = url;
  let text = await fetchText(base);
  if (/#EXT-X-STREAM-INF/.test(text)) {
    const lines = text.split(/\r?\n/);
    let best = null;
    let bestBw = -1;
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith("#EXT-X-STREAM-INF")) continue;
      const m = lines[i].match(/BANDWIDTH=(\d+)/);
      const bw = m ? Number(m[1]) : 0;
      const next = lines.slice(i + 1).find((l) => l.trim() && !l.startsWith("#"));
      if (next && bw > bestBw) {
        bestBw = bw;
        best = next.trim();
      }
    }
    if (best) {
      base = new URL(best, base).href;
      text = await fetchText(base);
    }
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let keyUri = null;
  let ivHex = null;
  let mapUri = null;
  let mediaSeq = 0;
  const segs = [];
  for (const l of lines) {
    if (l.startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
      mediaSeq = parseInt(l.split(":")[1], 10) || 0;
    } else if (l.startsWith("#EXT-X-KEY")) {
      const m = l.match(/METHOD=([A-Z0-9-]+)/);
      const u = l.match(/URI="([^"]+)"/);
      if (m && m[1] === "AES-128" && u) {
        keyUri = new URL(u[1], base).href;
        const iv = l.match(/IV=0x([0-9a-fA-F]+)/);
        ivHex = iv ? iv[1] : null;
      } else {
        keyUri = null;
      }
    } else if (l.startsWith("#EXT-X-MAP")) {
      const u = l.match(/URI="([^"]+)"/);
      if (u) mapUri = new URL(u[1], base).href;
    } else if (!l.startsWith("#")) {
      segs.push(new URL(l, base).href);
    }
  }
  if (!segs.length) throw new Error("koi segment nahi mila");
  if (/METHOD=SAMPLE-AES/.test(text)) throw new Error("SAMPLE-AES encrypted HLS support nahi hai");

  let cryptoKey = null;
  if (keyUri) {
    const kb = await (await fetch(keyUri, { credentials: "include" })).arrayBuffer();
    cryptoKey = await crypto.subtle.importKey("raw", kb, { name: "AES-CBC" }, false, ["decrypt"]);
  }

  const parts = [];
  let total = 0;
  if (mapUri) {
    const init = new Uint8Array(await (await fetch(mapUri, { credentials: "include" })).arrayBuffer());
    parts.push(init);
    total += init.length;
  }
  for (let i = 0; i < segs.length; i++) {
    const buf = new Uint8Array(await (await fetch(segs[i], { credentials: "include" })).arrayBuffer());
    let data = buf;
    if (cryptoKey) {
      let iv;
      if (ivHex) iv = hexToBytes(ivHex);
      else {
        iv = new Uint8Array(16);
        new DataView(iv.buffer).setUint32(12, (mediaSeq + i) >>> 0);
      }
      data = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, cryptoKey, buf));
    }
    parts.push(data);
    total += data.length;
    if (total > MAX_HLS_BYTES) throw new Error("600 MB se bada — beech me rok diya");
  }

  const isFmp4 = !!mapUri;
  const blob = new Blob(parts, { type: isFmp4 ? "video/mp4" : "video/mp2t" });
  const blobUrl = URL.createObjectURL(blob);
  const name = filename || safeName(url, "video." + (isFmp4 ? "mp4" : "ts"));
  const id = await api.downloads.download({ url: blobUrl, filename: name, saveAs: false });
  setTimeout(() => URL.revokeObjectURL(blobUrl), 180000);
  return { ok: true, id, filename: name, bytes: total, segments: segs.length };
}

/* ========================================================== messages */

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  const tabId = sender && sender.tab ? sender.tab.id : -1;

  if (msg.type === "vpa:media") {
    const items = (mediaByTab.get(tabId) || []).slice().sort((a, b) => b.ts - a.ts);
    sendResponse({ ok: true, items });
    return true;
  }
  if (msg.type === "vpa:dl") {
    directDownload(msg.url, msg.filename).then(
      (r) => sendResponse(r),
      (e) => sendResponse({ ok: false, error: e && e.message ? e.message : String(e) })
    );
    return true;
  }
  if (msg.type === "vpa:hls") {
    downloadHls(msg.url, msg.filename).then(
      (r) => sendResponse(r),
      (e) => sendResponse({ ok: false, error: e && e.message ? e.message : String(e) })
    );
    return true;
  }
});
