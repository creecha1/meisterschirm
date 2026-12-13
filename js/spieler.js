// Spieleransicht – Seite der Spieler. Zeigt nur, was die Spielleitung freigibt. Speichert nichts.
import { md, esc } from "./ui.js";
import { decodeFog, drawFog } from "./fog.js";

const PREFIX = "meisterschirm-";
const code = location.hash.slice(1).replace(/[^a-z0-9]/gi, "");
const $ = (s) => document.querySelector(s);
const main = $("#sp-inhalt");
let scene = { kind: "leer" }, mapImg = null, fog = null, via = null, lastMsg = 0, ended = false;

const setStatus = (text, ok = false) => { const el = $("#sp-status"); el.textContent = text; el.classList.toggle("ok", ok); };

function applyDesign(d) {
  if (!d) return;
  document.documentElement.dataset.theme = d;
}

// ---------- Anzeige ----------
function render() {
  const title = scene.title ? `<h2 class="sp-titel">${esc(scene.title)}</h2>` : "";
  if (scene.kind === "leer") {
    main.innerHTML = `<div class="sp-leer"><img src="icon.svg" alt="" width="72" height="72"><p>Die Spielleitung bereitet die nächste Szene vor …</p><p class="klein"><a href="impressum.html" target="_blank">Impressum &amp; Datenschutz</a></p></div>`;
  } else if (scene.kind === "bild") {
    main.innerHTML = `${title}<img class="sp-bild" src="${scene.src}" alt="${esc(scene.title || "Handout")}">`;
  } else if (scene.kind === "karte") {
    main.innerHTML = `${title}<canvas id="sp-karte" class="sp-bild"></canvas>`;
    mapImg = new Image();
    mapImg.onload = drawMap;
    mapImg.src = scene.src;
    fog = scene.fog ? decodeFog(scene.fog) : null;
  } else if (scene.kind === "text") {
    main.innerHTML = `${title}<article class="karte sp-text md">${md(scene.text || "")}</article>`;
  } else if (scene.kind === "initiative") {
    main.innerHTML = `<h2 class="sp-titel">Initiative · Runde ${esc(scene.round)}</h2>
      <ol class="sp-ini">${scene.list.map((x) => `<li class="${x.current ? "dran" : ""} ${x.gegner ? "gegner" : ""} ${x.status === "kampfunfähig" ? "tot" : ""}">
        <span class="sp-ini-name">${x.current ? "▶ " : ""}${esc(x.name)}</span>
        <span class="sp-ini-info">${x.gegner ? esc(x.status) : x.lp !== "" && x.lp != null ? `LP ${esc(x.lp)}${x.max ? ` / ${esc(x.max)}` : ""}` : ""}${x.zustand ? ` · ${esc(x.zustand)}` : ""}</span></li>`).join("")}</ol>`;
  }
}

function drawMap() {
  const c = $("#sp-karte"); if (!c || !mapImg?.complete) return;
  c.width = mapImg.naturalWidth; c.height = mapImg.naturalHeight;
  const ctx = c.getContext("2d");
  ctx.drawImage(mapImg, 0, 0);
  if (fog) drawFog(ctx, fog, c.width, c.height, "spieler");
}

function handle(msg) {
  if (!msg || typeof msg !== "object") return;
  lastMsg = Date.now();
  if (msg.t === "state") { ended = false; applyDesign(msg.design); scene = msg.scene || { kind: "leer" }; render(); if (via) setStatus(via === "fenster" ? "Verbunden (dieses Gerät)" : "Verbunden", true); }
  if (msg.t === "fog" && scene.kind === "karte") { fog = msg.fog ? decodeFog(msg.fog) : null; drawMap(); }
  if (msg.t === "design") applyDesign(msg.design);
  if (msg.t === "ende") { ended = true; scene = { kind: "leer" }; render(); setStatus("Spielleitung hat die Spieleransicht beendet"); }
}

// ---------- X-Card: anonym die aktuelle Szene stoppen ----------
let sendUp = null, xLast = 0;
document.getElementById("sp-x")?.addEventListener("click", () => {
  if (!sendUp) return setStatus("Noch nicht verbunden");
  if (Date.now() - xLast < 8000) return;
  xLast = Date.now();
  sendUp({ t: "xcard" });
  const b = document.getElementById("sp-x"); b.classList.add("gesendet"); b.textContent = "✓";
  setStatus("Die Spielleitung wurde anonym informiert", true);
  setTimeout(() => { b.classList.remove("gesendet"); b.textContent = "X"; }, 8000);
});

// ---------- Verbindung ----------
function peerOptions() { try { return JSON.parse(localStorage.getItem("ms-peer-server") || "null") || {}; } catch { return {}; } }

function viaBroadcast() {
  return new Promise((resolve) => {
    const bc = new BroadcastChannel(PREFIX + code);
    let got = false;
    bc.onmessage = (e) => {
      if (!got) { got = true; via = "fenster"; sendUp = (m) => bc.postMessage(m); setStatus("Verbunden (dieses Gerät)", true); resolve(true); }
      handle(e.data);
    };
    bc.postMessage({ t: "hallo" });
    setTimeout(() => { if (!got) { bc.close(); resolve(false); } }, 900);
  });
}

function loadPeerJs() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/peerjs.min.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}

let peer = null, retry = 0;
async function viaPeer() {
  via = "netz";
  try { await loadPeerJs(); } catch { setStatus("Verbindungsbibliothek konnte nicht geladen werden"); return; }
  const connect = () => {
    if (!ended) setStatus(retry ? "Verbindung unterbrochen – verbinde neu …" : "Verbinde mit der Spielleitung …");
    if (!peer || peer.destroyed) {
      peer = new window.Peer(undefined, { debug: 0, ...peerOptions() });
      peer.on("error", (e) => {
        if (!ended) setStatus(e.type === "peer-unavailable" ? "Spielleitung nicht erreichbar – ist die Spieleransicht dort gestartet?" : "Verbindungsproblem – neuer Versuch …");
        scheduleRetry();
      });
      peer.on("open", () => openConn());
    } else if (peer.open) openConn();
  };
  const openConn = () => {
    const c = peer.connect(PREFIX + code, { reliable: true });
    c.on("open", () => { retry = 0; sendUp = (m) => c.open && c.send(m); setStatus("Verbunden", true); });
    c.on("data", handle);
    c.on("close", () => { if (!ended) setStatus("Verbindung unterbrochen – verbinde neu …"); scheduleRetry(); });
  };
  let timer = null;
  const scheduleRetry = () => { clearTimeout(timer); retry++; timer = setTimeout(connect, Math.min(15000, 2000 * retry)); };
  connect();
}

// ---------- Start ----------
$("#sp-voll").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()).catch?.(() => {});
// Bildschirm wach halten (wo unterstützt)
const wake = async () => { try { await navigator.wakeLock?.request("screen"); } catch {} };
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && wake());
wake();

render();
if (!code) {
  setStatus("Kein Code im Link");
  main.innerHTML = `<div class="sp-leer"><p>Diese Seite braucht den Link aus der Spieleransicht der Spielleitung (er endet mit #code).</p></div>`;
} else if (!(await viaBroadcast())) {
  viaPeer();
}
