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

const MAX_MEM_BYTES = 600 * 1024 * 1024;
const MAX_DISK_BYTES = 8 * 1024 * 1024 * 1024;

async function fetchText(url) {
  const r = await fetch(url, { credentials: "include" });
  if (!r.ok) throw new Error("playlist HTTP " + r.status);
  return r.text();
}

function parseMaster(text, baseUrl) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const variants = [];
  const audio = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("#EXT-X-MEDIA") && /TYPE=AUDIO/.test(l)) {
      const u = l.match(/URI="([^"]+)"/);
      if (u) audio.push({ url: new URL(u[1], baseUrl).href, name: (l.match(/NAME="([^"]*)"/) || [])[1] || "audio" });
    } else if (l.startsWith("#EXT-X-STREAM-INF")) {
      const next = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
      if (!next) continue;
      const bw = Number((l.match(/BANDWIDTH=(\d+)/) || [])[1] || 0);
      const res = (l.match(/RESOLUTION=(\d+x\d+)/) || [])[1] || "";
      const codecs = (l.match(/CODECS="([^"]*)"/) || [])[1] || "";
      const audioOnly = codecs && !/avc|hvc|hev|vp0?8|vp0?9|av01/i.test(codecs);
      variants.push({ url: new URL(next, baseUrl).href, bandwidth: bw, resolution: res, codecs, audioOnly: !!audioOnly });
    }
  }
  return { variants, audio };
}

async function hlsInfo(url) {
  const text = await fetchText(url);
  if (!/#EXT-X-STREAM-INF/.test(text)) {
    return { ok: true, master: false, variants: [{ url, bandwidth: 0, resolution: "", audioOnly: false }], audio: [] };
  }
  const info = parseMaster(text, url);
  return { ok: true, master: true, variants: info.variants, audio: info.audio };
}

/* OPFS: segment disk par likho, memory me nahi — isliye bade video bhi chalte hai */
async function openOpfsWriter() {
  try {
    if (!navigator.storage || !navigator.storage.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const name = "vpa-" + Date.now() + ".part";
    const fh = await root.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    return { fh, w, root, name };
  } catch (e) {
    return null;
  }
}

async function downloadHls(url, filename, opts) {
  opts = opts || {};
  let base = url;
  let text = await fetchText(base);

  // master playlist: best video variant, ya audio playlist (opts.audio)
  if (/#EXT-X-STREAM-INF/.test(text)) {
    const info = parseMaster(text, base);
    if (opts.audio) {
      if (info.audio.length) {
        base = info.audio[0].url;
        text = await fetchText(base);
      } else {
        const a = info.variants.find((v) => v.audioOnly);
        if (a) {
          base = a.url;
          text = await fetchText(base);
        } else {
          throw new Error("is stream me alag audio playlist nahi hai");
        }
      }
    } else {
      let best = null;
      for (const v of info.variants) {
        if (v.audioOnly) continue;
        if (!best || v.bandwidth > best.bandwidth) best = v;
      }
      if (!best) best = info.variants[0];
      if (!best) throw new Error("koi variant nahi mila");
      base = best.url;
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
      } else if (!m || m[1] !== "NONE") {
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

  const opfs = await openOpfsWriter();
  const memParts = [];
  let total = 0;
  const cap = opfs ? MAX_DISK_BYTES : MAX_MEM_BYTES;

  const write = async (chunk) => {
    total += chunk.length;
    if (total > cap) throw new Error(opfs ? "8 GB se bada — rok diya" : "600 MB se bada — OPFS available nahi");
    if (opfs) await opfs.w.write(chunk);
    else memParts.push(chunk);
  };

  if (mapUri) {
    const init = new Uint8Array(await (await fetch(mapUri, { credentials: "include" })).arrayBuffer());
    await write(init);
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
    await write(data);
    if (i % 5 === 0 || i === segs.length - 1) {
      try {
        api.tabs.sendMessage(tabIdOfLastRequest, { type: "vpa:progress", text: "HLS " + (i + 1) + "/" + segs.length });
      } catch (e) {}
    }
  }

  const isFmp4 = !!mapUri;
  let blobUrl;
  if (opfs) {
    await opfs.w.close();
    const file = await opfs.fh.getFile();
    blobUrl = URL.createObjectURL(file);
  } else {
    blobUrl = URL.createObjectURL(new Blob(memParts, { type: isFmp4 ? "video/mp4" : "video/mp2t" }));
  }
  const name = filename || safeName(url, (opts.audio ? "audio." : "video.") + (isFmp4 ? "mp4" : "ts"));
  const id = await api.downloads.download({ url: blobUrl, filename: name, saveAs: false });
  setTimeout(async () => {
    URL.revokeObjectURL(blobUrl);
    if (opfs) {
      try {
        await opfs.root.removeEntry(opfs.name);
      } catch (e) {}
    }
  }, 180000);
  return { ok: true, id, filename: name, bytes: total, segments: segs.length, disk: !!opfs };
}

let tabIdOfLastRequest = -1;

/* ========================================================== messages */

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  const tabId = sender && sender.tab ? sender.tab.id : -1;
  tabIdOfLastRequest = tabId;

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
  if (msg.type === "vpa:hls-info") {
    hlsInfo(msg.url).then(
      (r) => sendResponse(r),
      (e) => sendResponse({ ok: false, error: e && e.message ? e.message : String(e) })
    );
    return true;
  }
  if (msg.type === "vpa:hls") {
    downloadHls(msg.url, msg.filename, { audio: !!msg.audio }).then(
      (r) => sendResponse(r),
      (e) => sendResponse({ ok: false, error: e && e.message ? e.message : String(e) })
    );
    return true;
  }
});
