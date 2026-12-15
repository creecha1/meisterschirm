// Offline-Fähigkeit: App-Dateien zwischenspeichern (KI braucht natürlich Internet).
const CACHE = "meisterschirm-v50";
const FILES = ["./", "index.html", "css/app.css", "js/app.js", "js/store.js", "js/ai.js", "js/library.js", "js/dice.js", "js/maps.js", "js/ui.js", "js/glossary.js", "js/handouts.js", "js/sound.js", "js/costs.js", "js/compat.js", "js/oracle.js", "js/campaigns.js", "js/systeme.js", "js/regelanalyse.js", "js/freie.js", "js/icons.js", "js/changelog.js", "js/share.js", "js/fog.js", "js/spieler.js", "spieler.html", "impressum.html", "vendor/peerjs.min.js", "vendor/qrcode.mjs", "icon.svg", "manifest.webmanifest", "vendor/anthropic-sdk.mjs", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // KI-Anbieter und fremde Server nie über den Cache
  // Musik streamt der Browser selbst (Teilanfragen), daher nicht über den Cache
  if (url.pathname.includes("/audio/musik/")) return;
  // Netzwerk zuerst (damit Updates ankommen), Cache als Rückfall
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }) // immer beim Server nachfragen – sonst mischen sich alte und neue Dateien
      .then((res) => {
        if (res.ok && (url.origin === location.origin)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
