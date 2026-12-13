/* Video Player Assistant — background script.
   No network access, no analytics. Only wires the toolbar button and settings. */

const api = typeof browser !== "undefined" ? browser : chrome;

const DEFAULTS = {
  enabled: true,
  sites: {},
  autoOpen: false,
  resume: true,
  miniOnHide: false,
  fps: 30,
  speed: 1,
  boost: 100,
  balance: 0,
  subOn: true,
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

api.runtime.onInstalled.addListener(async () => {
  const got = await api.storage.local.get("settings");
  if (!got.settings) await api.storage.local.set({ settings: DEFAULTS });
});
