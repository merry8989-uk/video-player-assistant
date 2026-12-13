const api = typeof browser !== "undefined" ? browser : chrome;

async function activeTab() {
  const tabs = await api.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0];
}

async function getSettings() {
  const got = await api.storage.local.get("settings");
  return got.settings || {};
}

document.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("ver").textContent = "v" + api.runtime.getManifest().version;
  const tab = await activeTab();
  const S = await getSettings();
  const origin = tab && tab.url ? new URL(tab.url).origin : "";
  const siteOn = !(S.sites && S.sites[origin] === false) && S.enabled !== false;
  const box = document.getElementById("siteOn");
  box.checked = siteOn;

  box.addEventListener("change", async () => {
    const cur = (await getSettings()) || {};
    cur.sites = cur.sites || {};
    cur.sites[origin] = box.checked;
    await api.storage.local.set({ settings: cur });
  });

  document.getElementById("toggle").addEventListener("click", async () => {
    if (!tab || !tab.id) return;
    try {
      const res = await api.tabs.sendMessage(tab.id, { type: "vpa:toggle" });
      document.getElementById("vcount").textContent = res && res.videos !== undefined ? res.videos + " video" : "ok";
      window.close();
    } catch (e) {
      document.getElementById("vcount").textContent = "page reload karo";
    }
  });

  document.getElementById("opts").addEventListener("click", () => {
    api.runtime.openOptionsPage();
    window.close();
  });

  if (tab && tab.id) {
    try {
      const st = await api.tabs.sendMessage(tab.id, { type: "vpa:status" });
      document.getElementById("vcount").textContent = (st && st.videos) + " video";
    } catch (e) {
      document.getElementById("vcount").textContent = "is tab par nahi chala";
    }
  }
});
