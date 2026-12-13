// Spieleransicht – Seite der Spielleitung.
// Zwei Wege zu den Spielern:
//  1. BroadcastChannel: weiteres Fenster im selben Browser (z. B. zweiter Bildschirm, Beamer) – ohne Internet.
//  2. PeerJS (WebRTC): andere Geräte. Nur der Verbindungsaufbau läuft über den PeerJS-Server, die Inhalte direkt.
// Die Spieler sehen nur, was ausdrücklich mit show() gezeigt wird.
import { state, save } from "./store.js";

export const PREFIX = "meisterschirm-";
let code = null, peer = null, bc = null, net = "aus", lastError = "", retryTimer = null;
const conns = new Set();
let latest = { t: "state", design: "fantasy", scene: { kind: "leer" } };
const listeners = new Set();
export const onStatus = (fn) => listeners.add(fn);
const notify = () => listeners.forEach((fn) => fn(status()));

const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
const design = () => document.documentElement.dataset.theme || "fantasy";

export function playerLink(c = code) {
  return new URL(`spieler.html#${c}`, location.href.split("#")[0]).href;
}

export function status() {
  return { active: !!code, code, link: code ? playerLink() : "", players: conns.size, net, error: lastError, scene: latest.scene };
}

function loadPeerJs() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "vendor/peerjs.min.js";
    s.onload = res; s.onerror = () => rej(new Error("PeerJS konnte nicht geladen werden."));
    document.head.appendChild(s);
  });
}
/** Optional eigener PeerJS-Server (z. B. für Tests oder Datenschutz): localStorage "ms-peer-server" = {"host":…,"port":…,"path":…,"secure":…} */
export function peerOptions() {
  try { return JSON.parse(localStorage.getItem("ms-peer-server") || "null") || {}; } catch { return {}; }
}

function connectPeer(attempt = 0) {
  if (!code) return;
  net = "verbinde"; notify();
  const p = new window.Peer(PREFIX + code, { debug: 0, ...peerOptions() });
  peer = p;
  p.on("open", () => { net = "online"; lastError = ""; notify(); });
  p.on("connection", (c) => {
    c.on("open", () => { conns.add(c); c.send(latest); notify(); });
    c.on("data", (d) => { if (d?.t === "xcard") xListeners.forEach((fn) => fn()); });
    c.on("close", () => { conns.delete(c); notify(); });
    c.on("error", () => { conns.delete(c); notify(); });
  });
  p.on("disconnected", () => { if (peer === p && code) { net = "verbinde"; notify(); setTimeout(() => !p.destroyed && p.reconnect(), 2000); } });
  p.on("error", (e) => {
    if (peer !== p) return;
    lastError = e.type || String(e);
    if (e.type === "unavailable-id" && attempt < 6) {
      // Code ist noch vom letzten Laden belegt – kurz warten und erneut versuchen
      p.destroy(); retryTimer = setTimeout(() => connectPeer(attempt + 1), 4000);
      net = "verbinde"; notify(); return;
    }
    if (["network", "server-error", "socket-error", "socket-closed"].includes(e.type)) {
      net = "offline"; notify();
      p.destroy(); retryTimer = setTimeout(() => connectPeer(0), 8000);
      return;
    }
    notify();
  });
}

const xListeners = new Set();
/** X-Card: ein Spieler möchte die aktuelle Szene anonym stoppen. */
export const onXCard = (fn) => xListeners.add(fn);

export async function start() {
  if (code) return status();
  code = state.shareCode || randomCode();
  state.shareCode = code; save();
  latest.design = design();
  bc = new BroadcastChannel(PREFIX + code);
  bc.onmessage = (e) => { if (e.data?.t === "hallo") bc.postMessage(latest); if (e.data?.t === "xcard") xListeners.forEach((fn) => fn()); };
  notify();
  try { await loadPeerJs(); connectPeer(); } catch (e) { net = "offline"; lastError = e.message; notify(); }
  return status();
}

export function stop() {
  clearTimeout(retryTimer);
  broadcast({ t: "ende" });
  // Kurz warten, damit die Nachricht „beendet“ noch ankommt, dann Verbindungen schließen
  const oldConns = [...conns], oldPeer = peer;
  conns.clear(); peer = null;
  setTimeout(() => { oldConns.forEach((c) => c.close()); oldPeer?.destroy(); }, 600);
  bc?.close(); bc = null;
  code = null; net = "aus";
  notify();
}

/** Neuer Code: alte Links werden ungültig (z. B. wenn ein Link in falsche Hände geraten ist). */
export async function newCode() {
  stop(); state.shareCode = ""; save();
  return start();
}

function broadcast(msg) {
  bc?.postMessage(msg);
  for (const c of conns) if (c.open) try { c.send(msg); } catch {}
}

/** Neue Szene für die Spieler: {kind: "leer"|"bild"|"karte"|"text"|"initiative", …}. */
export function show(scene) {
  latest = { t: "state", design: design(), scene: { ...scene, ts: Date.now() } };
  broadcast(latest);
  notify();
}

export const current = () => latest.scene;

/** Nur den Nebel der gerade gezeigten Karte aktualisieren (klein, schnell). */
export function updateFog(key, fog) {
  if (latest.scene.kind !== "karte" || latest.scene.key !== key) return;
  latest.scene.fog = fog;
  broadcast({ t: "fog", fog });
}

export function setDesign(d) {
  latest.design = d;
  broadcast({ t: "design", design: d });
}
