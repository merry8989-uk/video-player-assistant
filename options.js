const api = typeof browser !== "undefined" ? browser : chrome;

const LABELS = {
  togglePanel: "Panel on/off",
  playPause: "Play / pause",
  back10: "10 second peeche",
  fwd10: "10 second aage",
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

let S = {};

function status(msg) {
  const el = document.getElementById("status");
  el.textContent = msg;
  setTimeout(() => (el.textContent = ""), 3000);
}

function comboFromEvent(e) {
  const parts = [];
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (e.metaKey) parts.push("Meta");
  let key = e.key;
  if (["Control", "Alt", "Shift", "Meta"].includes(key)) return null;
  if (key === " ") key = "Space";
  if (key.length === 1) key = key.toLowerCase();
  parts.push(key);
  return parts.join("+");
}

function renderKeys() {
  const card = document.getElementById("keysCard");
  card.querySelectorAll(".row").forEach((n) => n.remove());
  Object.keys(LABELS).forEach((name) => {
    const row = document.createElement("div");
    row.className = "row";
    const label = document.createElement("label");
    label.textContent = LABELS[name];
    const input = document.createElement("input");
    input.type = "text";
    input.className = "keycap";
    input.value = (S.shortcuts && S.shortcuts[name]) || "";
    input.dataset.key = name;
    input.readOnly = true;
    input.addEventListener("focus", () => input.classList.add("listening"));
    input.addEventListener("blur", () => input.classList.remove("listening"));
    input.addEventListener("keydown", (e) => {
      e.preventDefault();
      if (e.key === "Backspace" || e.key === "Delete") {
        input.value = "";
        S.shortcuts[name] = "";
        save();
        return;
      }
      const combo = comboFromEvent(e);
      if (!combo) return;
      input.value = combo;
      S.shortcuts[name] = combo;
      save();
      input.blur();
    });
    row.appendChild(label);
    row.appendChild(input);
    card.appendChild(row);
  });
}

async function load() {
  const got = await api.storage.local.get("settings");
  S = got.settings || {};
  S.shortcuts = S.shortcuts || {};
  document.getElementById("autoOpen").checked = !!S.autoOpen;
  document.getElementById("resume").checked = S.resume !== false;
  document.getElementById("miniOnHide").checked = !!S.miniOnHide;
  document.getElementById("fps").value = S.fps || 30;
  document.getElementById("speed").value = S.speed || 1;
  renderKeys();
  const m = api.runtime.getManifest();
  document.getElementById("stamp").textContent =
    "Version " + m.version + " — build " + new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

function save() {
  api.storage.local.set({ settings: S }).then(() => status("Save ho gaya"), () => status("Save fail"));
}

document.addEventListener("DOMContentLoaded", async () => {
  await load();

  ["autoOpen", "resume", "miniOnHide"].forEach((id) => {
    document.getElementById(id).addEventListener("change", (e) => {
      S[id] = e.target.checked;
      save();
    });
  });
  document.getElementById("fps").addEventListener("change", (e) => {
    const v = Number(e.target.value);
    if (v >= 1 && v <= 120) {
      S.fps = v;
      save();
    }
  });
  document.getElementById("speed").addEventListener("change", (e) => {
    const v = Number(e.target.value);
    if (v >= 0.1 && v <= 4) {
      S.speed = v;
      save();
    }
  });

  document.getElementById("exportBtn").addEventListener("click", async () => {
    const all = await api.storage.local.get(null);
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "video-player-assistant-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    status("Backup download ho gaya");
  });

  document.getElementById("importBtn").addEventListener("click", () => {
    document.getElementById("importFile").click();
  });
  document.getElementById("importFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      await api.storage.local.set(data);
      status("Restore ho gaya — page reload karo");
      await load();
    } catch (err) {
      status("File padhi nahi gayi: " + err.message);
    }
  });

  document.getElementById("clearBtn").addEventListener("click", async () => {
    if (!confirm("Settings, notes, bookmarks aur resume points sab mit jaayenge. Aage badhe?")) return;
    await api.storage.local.clear();
    status("Sab data clear ho gaya");
    await load();
  });
});
