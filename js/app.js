import { state, loadState, save, uid, replaceState, chunks, defaultState, kv, wipeAll } from "./store.js";
import { ask, askJSON, research, systemPrompt, hasKey, testKey, usesClaude } from "./ai.js";
import * as Compat from "./compat.js";
import { viewOrakel, prepSection, bindPrep, genPrep, box as OracleBox, speak as speakText, bookParts, bookEstimate, fillFromBook, oracleForBook } from "./oracle.js";
import * as Camp from "./campaigns.js";
import { analysiere, analyseSchaetzung, katalogProfil } from "./regelanalyse.js";
import { SYSTEME, systemFuer, mod as attrMod, vz, wuerfel, wuerfleCoc, PUNKTEKAUF, STANDARD5, F5, AP, FP } from "./systeme.js";
import { icon } from "./icons.js";
import { VERSION, CHANGELOG } from "./changelog.js";
import { HOLEN, ABENTEUER, holeOpen5e, ladeAdresse } from "./freie.js";
import { importFile, removeDoc, search, formatExcerpts, docText, OCR_SPRACHEN, KINDS, RULE_KINDS, scopedSearch, scopeDocs, scopeIds, readScan, scanEstimate, scanDone, retryFailed } from "./library.js";
import { roll, describe } from "./dice.js";
import { generate, STYLES, TYPES } from "./maps.js";
import { $, $$, esc, md, toast, download, errMsg } from "./ui.js";
import { KINDS as HANDOUT_KINDS, EMPTY as HANDOUT_EMPTY, drawHandout, handoutText } from "./handouts.js";
import * as Sound from "./sound.js";
import * as Costs from "./costs.js";
import * as Share from "./share.js";
import { createFog, paint, encodeFog, drawFog } from "./fog.js";
import qrcode from "../vendor/qrcode.mjs";
import { createGlossary, activeGlossary, parseEntries, mergeEntries, toCSV, glossaryPrompt, migrateGlossary } from "./glossary.js";

// ======================================================================
// Kontext für die KI
// ======================================================================
const ENTITY_TYPES = { nsc: "NSC", ort: "Ort", fraktion: "Fraktion", faden: "Offener Faden", gegenstand: "Gegenstand", notiz: "Notiz" };

function memoryContext(limit = 9000) {
  const c = state.campaign;
  let out = `KAMPAGNE: ${c.name}\n${c.systemName ? `Regelsystem: ${c.systemName}\n` : ""}`;
  const cur = Camp.currentAdv(), multi = Camp.adventures().length > 1;
  if (multi) out += `AKTUELLES ABENTEUER: ${cur.titel}\n`;
  if (c.pitch) out += `Prämisse: ${c.pitch}\n`;
  if (c.tone) out += `Ton/Stil: ${c.tone}\n`;
  if (scopeDocs().length) out += `Bücher dieser Kampagne: ${scopeDocs().map((d) => `${d.name} (${KINDS[d.kind] || d.kind})`).join(", ")}\n`;
  const ents = Camp.visibleEntities().slice().reverse();
  if (ents.length) {
    out += "\nKAMPAGNENGEDÄCHTNIS:\n";
    for (const e of ents) {
      const line = `- [${ENTITY_TYPES[e.type] || e.type}] ${e.name}: ${e.text.replace(/\n+/g, " ")}\n`;
      if (out.length + line.length > limit) break;
      out += line;
    }
  }
  const prior = Camp.priorContext(cur.id); if (prior) out += `\n${prior}`;
  if (c.notes) out += `\nNOTIZEN DER SPIELLEITUNG:\n${c.notes.slice(0, 1500)}\n`;
  if (c.current) out += `\nGERADE LÄUFT: ${Camp.sessionLabel(c.current)}\n`;
  // Eigenständige Abenteuer kennen nur ihre eigenen Sitzungen; aufbauende (und die Kampagne mit einem Abenteuer) alle
  const own = multi && !cur.aufbauend ? new Set(Camp.nrsOf(cur.id)) : null;
  const sums = state.summaries.filter((x) => !own || own.has(x.session)).slice(-3);
  if (sums.length) out += "\nBISHERIGE SITZUNGEN:\n" + sums.map((s) => `${Camp.sessionLabel(s.session)}: ${s.text}`).join("\n");
  const recent = state.log.filter((l) => !own || own.has(l.session)).slice(-15);
  if (recent.length) out += "\nLETZTE LOGEINTRÄGE:\n" + recent.map((l) => `- (S${l.session}) ${l.text}`).join("\n");
  return out;
}

async function buildSystem({ query = "", useLib = true, useMem = true, extra = "", hits: given = null, keinFund = false } = {}) {
  let ctx = "";
  let hits = given || [];
  if (useMem) ctx += memoryContext() + "\n\n";
  if (!given && useLib && query && scopeDocs().length) hits = await scopedSearch(query, { k: 8 });
  ctx += formatExcerpts(hits);
  if (keinFund) ctx += "In der Bibliothek wurde zu dieser Frage keine passende Stelle gefunden. Sag das offen und zitiere keine Regeln, die du nicht sicher kennst.\n";
  return { system: systemPrompt(ctx + (extra ? "\n\n" + extra : "")), hits };
}

// Der Vorschlagsblock <kampagne>…</kampagne> am Ende einer Antwort wird nie angezeigt
const hideBlock = (t) => t.replace(/\s*<kampagne>[\s\S]*$/i, "").replace(/\s*<kamp?a?g?n?e?$/i, "");
const PROPOSE = `KAMPAGNEN-VORSCHLÄGE: Wenn deine Antwort neue, dauerhaft wichtige Dinge für die Kampagne enthält (benannte NSCs, Orte, Fraktionen, Gegenstände, offene Fäden), hänge GANZ AM ENDE einen Block an:
<kampagne>[{"type": "nsc"|"ort"|"fraktion"|"gegenstand"|"faden"|"notiz", "name": "…", "text": "1–3 Sätze zum Nachschlagen; Geheimnisse als „Geheimnis (nur SL): …“"}]</kampagne>
Höchstens 6 Einträge, nur Neues oder Ergänzungen zu Bekanntem. Bei Regelfragen, Listen ohne Bezug oder Smalltalk KEINEN Block. Erwähne den Block nicht im Text.`;

// Streaming-Ausgabe in ein Element
async function streamInto(el, opts) {
  el.innerHTML = '<p class="denkt">Denkt nach …</p>';
  let text = "";
  try {
    text = await ask({
      ...opts,
      onText: (t) => {
        text += t;
        el.innerHTML = md(hideBlock(text));
      },
    });
    el.innerHTML = md(hideBlock(text));
    return text;
  } catch (e) {
    el.innerHTML = `<p class="fehler">${esc(errMsg(e))}</p>`;
    throw e;
  }
}

function needKey() {
  if (hasKey()) return false;
  toast("Bitte zuerst einen KI-Zugang in den Einstellungen einrichten (Claude oder kostenlos).", "warn");
  go("einstellungen");
  return true;
}

// ======================================================================
// Navigation
// ======================================================================
const VIEWS = {
  willkommen: { title: "Startseite", icon: "start", render: viewWillkommen },
  start: { title: "Kampagnen", icon: "tisch", render: (m) => { if (campTab === "orakel") campTab = "abenteuer"; viewStart(m); } }, // aus dem Menü landet man nie im Orakel
  live: { title: "Live-Modus", icon: "live", render: viewLive },
  assistent: { title: "KI fragen", icon: "assistent", render: viewAssistent },
  orakel: { title: "Orakel", icon: "orakel", render: (m) => kampRoute("orakel")(m) },
  bibliothek: { title: "Bibliothek", icon: "bibliothek", render: viewBibliothek },
  recherche: { title: "Recherche", icon: "recherche", render: viewRecherche },
  karten: { title: "Karten", icon: "karten", render: (m) => kampRoute("material", "karten")(m) },
  handouts: { title: "Handouts", icon: "handouts", render: (m) => kampRoute("material", "handouts")(m) },
  charaktere: { title: "Charaktere", icon: "charaktere", render: (m) => kampRoute("charaktere")(m) },
  kampf: { title: "Würfel & Kampf", icon: "kampf", render: viewKampf },
  klang: { title: "Klangkulisse", icon: "klang", render: (m) => kampRoute("material", "klang")(m) },
  teilen: { title: "Spieleransicht", icon: "teilen", render: viewTeilen },
  log: { title: "Kampagnen", icon: "log", render: (m) => { campTab = "abenteuer"; viewStart(m); } }, // alte Links: Log steckt jetzt in den Abenteuern
  uebersetzen: { title: "Übersetzen", icon: "uebersetzen", render: viewUebersetzen },
  glossar: { title: "Glossar", icon: "glossar", render: viewGlossar },
  spielleitung: { title: "KI-Spielleitung", icon: "spielleitung", render: viewSpielleitung },
  einstellungen: { title: "Einstellungen", icon: "einstellungen", render: viewEinstellungen },
};

function go(name) {
  if (!VIEWS[name]) name = "start";
  location.hash = name;
}
function route() {
  const name = location.hash.slice(1) || "willkommen";
  const v = VIEWS[name] || VIEWS.start;
  const top = PARENT[name] || name;
  $$("#nav a").forEach((a) => a.classList.toggle("aktiv", a.dataset.view === top));
  $("#titel").textContent = v.title;
  const main = $("#inhalt");
  main.innerHTML = "";
  main.scrollTop = 0;
  if (top !== "live") { liveTool = ""; livePicked = false; }
  if (name === "assistent" || name === "live") schubladeZu();
  $("#ki-knopf").hidden = name === "assistent" || name === "live";
  // Im Live-Modus während einer laufenden Sitzung kein Reiter-Streifen (Platz am Tisch); Einsteiger sehen die fortgeschrittenen Reiter nicht
  let tabs = SUBTABS[top];
  if (tabs && name === "live" && state.campaign.current) tabs = null;
  if (tabs) tabs = tabs.filter(([k]) => profi() || !FORTGESCHRITTEN.has(k) || k === name);
  if (tabs) {
    main.innerHTML = `<nav class="k-reiter seiten-reiter">${tabs.map(([k, t]) => `<a href="#${k}" class="${k === name ? "an" : ""}">${t}</a>`).join("")}</nav><div id="seite"></div>`;
    v.render($("#seite"));
  } else v.render(main);
  const dsel = $("#design"); if (dsel) dsel.value = document.documentElement.dataset.theme;
  document.body.classList.remove("nav-offen");
}

// Menü: fünf Punkte – Startseite, ▶ Spielen, Kampagnen, Bibliothek, Einstellungen. Alles andere sind Seiten-Reiter darunter.
const NAV = ["willkommen", "start", "bibliothek", "einstellungen"];
const profi = () => state.settings.modus !== "einsteiger";
const NAV_LABEL = { start: "Kampagnen", bibliothek: "Bibliothek", willkommen: "Startseite" };
// Unterseiten: welche Seite im Menü markiert wird, und Reiter oben auf der Seite
const PARENT = { orakel: "start", charaktere: "start", handouts: "start", karten: "start", klang: "start", log: "start", recherche: "bibliothek", uebersetzen: "bibliothek", glossar: "bibliothek", spielleitung: "live", kampf: "live", teilen: "live" };
const SUBTABS = {
  live: [["live", "Live"], ["spielleitung", "KI leitet"], ["kampf", "Kampf"], ["teilen", "Spieleransicht"]],
  bibliothek: [["bibliothek", "Bücher"], ["recherche", "Im Netz recherchieren"], ["uebersetzen", "Übersetzen"], ["glossar", "Glossar"]],
};
// Einsteiger sehen nur das Nötigste: die Reiter für Fortgeschrittene fehlen (die Adressen funktionieren weiter)
const FORTGESCHRITTEN = new Set(["handouts", "karten", "klang", "spielleitung", "kampf", "teilen", "uebersetzen", "glossar"]);
const navLink = (k, sub = false) => `<a href="#${k}" data-view="${k}" class="${sub ? "unter" : ""}"><span class="ico">${icon(VIEWS[k].icon)}</span><span>${NAV_LABEL[k] || VIEWS[k].title}</span></a>`;
/** Großer Knopf „Spielen“ oben im Menü – zeigt die Sitzung, die als Nächstes dran ist. */
const playButton = () => { const c = state.campaign, nr = c.current || c.liveNr || Camp.nextSession();
  return `<a href="#live" data-view="live" class="nav-spielen"><span class="ico">${icon("live")}</span><span><b>Spielen</b><small>${c.current ? `${Camp.sessionLabel(nr)} läuft` : `${Camp.sessionLabel(nr)}`}</small></span></a>`; };
function renderNav() {
  $("#nav").innerHTML = `<a href="#start" class="nav-kampagne" title="Aktive Kampagne – hier wechseln"><small>Aktive Kampagne</small><b id="nav-kampagne"></b></a>` + playButton() + NAV.map((k) => navLink(k)).join("") + `<button class="nav-modus" id="nav-modus" title="Zwischen Einsteiger-Ansicht und allen Funktionen wechseln"><span>Ansicht: ${profi() ? "alle Funktionen" : "Einsteiger"}</span><small>${profi() ? "auf Einsteiger umstellen" : "alle Funktionen zeigen"}</small></button><button class="nav-version" id="nav-neu" title="Was ist neu?">Version ${VERSION} · Was ist neu</button>`;
  $("#nav-neu").onclick = showChangelog;
  $("#nav-modus").onclick = () => { state.settings.modus = profi() ? "einsteiger" : "profi"; save(); renderNav(); route(); toast(profi() ? "Alle Funktionen sichtbar." : "Einsteiger-Ansicht: nur das Wichtigste. Alles andere jederzeit über „Alle Funktionen zeigen“."); };
  updateNavCampaign();
}
/** Changelog als Dialog. */
function changelogHTML(n = CHANGELOG.length) {
  return CHANGELOG.slice(0, n).map((e) => `<section class="log-eintrag"><h4><span class="log-v">${e.v}</span>${esc(e.t)}${e.d ? ` <small>${esc(e.d)}</small>` : ""}</h4><ul>${e.p.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>`).join("");
}
function showChangelog() {
  const d = dialog(`<h3>Was ist neu</h3><div class="changelog">${changelogHTML()}</div>`, null, "Schließen");
  d.querySelector("button[value=abbrechen]").remove();
  try { localStorage.setItem("ms-version-gesehen", VERSION); } catch {}
}
/** Nach einem Update einmal kurz auf die Neuerungen hinweisen. */
function announceUpdate() {
  let seen = null; try { seen = localStorage.getItem("ms-version-gesehen"); } catch {}
  if (seen === VERSION) return;
  try { localStorage.setItem("ms-version-gesehen", VERSION); } catch {}
  if (seen === null && !state.settings.apiKey && !state.campaign.entities.length && !state.log.length) return; // ganz neue Nutzer nicht mit dem Changelog begrüßen
  toast(`Meisterschirm ${VERSION}: ${CHANGELOG[0].t}. Details unter „Was ist neu“ im Menü.`);
}

function updateNavCampaign() {
  const el = $("#nav-kampagne");
  if (el) el.textContent = state.campaign.name || "Ohne Namen";
  const sp = $(".nav-spielen"); if (sp) sp.outerHTML = playButton();
  $$("#nav a").forEach((a) => a.classList.toggle("aktiv", a.dataset.view === (PARENT[location.hash.slice(1)] || location.hash.slice(1) || "start")));
}

// ======================================================================
// Ansicht: Startseite – Begrüßung der Spielleitung
// ======================================================================
const SPRUECHE = [
  "Wer die Geschichte hütet, hält die Welt zusammen.",
  "Hinter dem Schirm beginnt jede Legende.",
  "Die Würfel entscheiden – doch du gibst ihnen Bedeutung.",
  "Eine gute Spielleitung kennt die Regeln. Eine große kennt ihre Spieler.",
  "Jede Welt wartet darauf, erzählt zu werden.",
  "Das Abenteuer ruft – und du antwortest.",
];
function viewWillkommen(main) {
  const s = state.settings, c = state.campaign;
  const h = new Date().getHours();
  const zeit = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 18 ? "Seid gegrüßt" : "Guten Abend";
  const spruch = SPRUECHE[new Date().getDate() % SPRUECHE.length];
  const nr = c.current || Camp.nextSession();
  const sess = Camp.sessions().find((x) => x.nr === nr);
  const bereit = sess && (sess.prep || c.liveTexts?.[nr]?.length || p8(nr)?.start);
  const prev = Camp.prevSummary(nr);
  main.innerHTML = `
    <section class="willkommen">
      <img src="icon.svg" alt="" class="willkommen-wappen">
      <p class="willkommen-gruss">${zeit},</p>
      <h1 class="willkommen-titel">Meisterin oder Meister der Geschichten</h1>
      <p class="willkommen-spruch">„${esc(spruch)}“</p>
    </section>
    <section class="willkommen-wege">
      <a class="w-karte w-haupt" href="#live" id="w-spielen">
        <small>${c.current ? "Die Sitzung läuft" : "Weiterspielen"}</small>
        <b>${esc(c.name)}</b>
        <span>${Camp.sessionLabel(nr)}${sess?.titel ? ` · ${esc(sess.titel)}` : ""}${c.current ? "" : bereit ? " · spielbereit" : " · noch nicht vorbereitet"}</span>
        ${prev ? `<em>Zuletzt: ${esc(plain(prev.text).split(/(?<=[.!?])\s/)[0].slice(0, 160))}</em>` : ""}
      </a>
      <a class="w-karte" href="#start"><small>Vorbereiten</small><b>Kampagnen</b><span>Sitzungen planen, Vorlesetexte schreiben, die Welt pflegen</span></a>
      <a class="w-karte" href="#orakel"><small>Neu erschaffen</small><b>Das Orakel (KI-Planer)</b><span>Die KI plant aus deinem Regelwerk Stimmung, Idee, Sitzungen und Vorlesetexte – du entscheidest bei jedem Schritt</span></a>
    </section>
    ${!hasKey() ? `<p class="hinweis willkommen-hinweis">Für die KI-Funktionen fehlt noch ein Zugang. <a href="#einstellungen">Jetzt einrichten →</a> Würfel, Kampf, Bibliothek und Vorlesetexte gehen auch ohne.</p>` : ""}`;
  $("#w-spielen").onclick = () => { livePicked = true; };
}

// ---------- „Spielen“: zuerst die Kampagne wählen ----------
let livePicked = false;
function viewLiveAuswahl(main) {
  const all = Camp.list();
  main.innerHTML = `
    <section class="live-auswahl">
      <h2>Welche Kampagne spielt ihr heute?</h2>
      <div class="live-auswahl-liste">${all.map((m) => `
        <button class="w-karte ${Camp.isActive(m.id) ? "w-haupt" : ""}" data-spiel="${m.id}">
          <small>${m.lastPlayed ? `zuletzt ${dateDE(m.lastPlayed)}` : "noch nicht gespielt"}</small>
          <b>${esc(m.name)}</b>
          <span>${m.total ? `${m.played} von ${m.total} Sitzungen gespielt` : "noch keine Sitzung"}${m.tone ? ` · ${esc(m.tone)}` : ""}</span>
        </button>`).join("")}</div>
      <h3 class="live-modus-titel">Oder ein anderer Modus</h3>
      <div class="live-auswahl-liste"><a class="w-karte" href="#spielleitung"><small>Beta</small><b>Die KI leitet</b><span>Ihr spielt, die KI erzählt, spielt die Figuren und fordert Würfe an.</span></a></div>
      <p class="klein"><a href="#start">Neue Kampagne anlegen oder vorbereiten →</a></p>
    </section>`;
  $$("[data-spiel]", main).forEach((b) => (b.onclick = async () => {
    try { if (!Camp.isActive(b.dataset.spiel)) { await Camp.switchTo(b.dataset.spiel); updateNavCampaign(); } livePicked = true; state.campaign.liveNr = 0; save(); viewLive(main); }
    catch (e) { toast(errMsg(e), "fehler"); }
  }));
}

// ======================================================================
// Ansicht: Kampagnen (Startseite) – Liste aller Kampagnen, darunter die aktive mit Reitern
// ======================================================================
// Eine einzige Leiste für alles rund um die Kampagne. „orakel“ ist ein Unterort von „Abenteuer“ und steht nicht in der Leiste.
const CAMP_TABS = [["uebersicht", "Übersicht"], ["abenteuer", "Abenteuer"], ["welt", "Welt"], ["charaktere", "Charaktere"], ["material", "Material"], ["dokumente", "Dokumente"], ["notizen", "Notizen"]];
let weltFilter = { typ: "", adv: "" }; // Schnellzugriff im Reiter Welt (auch von den Abenteuer-Karten gesetzt)
let matSub = "mappe"; // Unterbereich im Reiter Material: mappe | handouts | karten | klang
/** Öffnet die Kampagnen-Seite mit dem gewünschten Reiter (auch von den alten Adressen #orakel, #charaktere, #handouts … aus). */
const kampRoute = (tab, sub) => (m) => { campTab = tab; if (sub) matSub = sub; viewStart(m); };
let campTab = "uebersicht";
let openSession = 0; // in „Sitzungen“ aufgeklappte Sitzung
const dateDE = (ts) => (ts ? new Date(ts).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" }) : "");
const oracleCtx = () => ({ addFoes, needKey, go, openHandout, shareText: (t) => shareScene({ kind: "text", text: t }, "Vorlesetext"), onCampaign: updateNavCampaign });

function viewStart(main) {
  const c = state.campaign;
  const all = Camp.list();
  main.innerHTML = `
    ${!hasKey() ? `<div class="hinweis">Willkommen! Für die KI-Funktionen brauchst du einen KI-Zugang: einen Claude-API-Schlüssel (beste Qualität) oder einen kostenlosen Anbieter. <a href="#einstellungen">Jetzt einrichten →</a><br><small>Würfel, Kampf-Tracker, Karten, Bibliothekssuche und Log funktionieren auch ohne.</small></div>` : ""}
    <div class="k-leiste" role="tablist" aria-label="Kampagnen">
      ${all.map((m) => `<button class="k-chip ${Camp.isActive(m.id) ? "an" : ""}" data-kamp="${m.id}" title="${esc(m.tone)}">
        <b>${esc(m.name)}</b><small>${m.total ? `${m.played} von ${m.total} Sitzungen` : "noch nicht gespielt"}${m.lastPlayed ? ` · ${dateDE(m.lastPlayed)}` : ""}</small></button>`).join("")}
      <button class="k-chip k-neu" id="k-neu">＋ Neue Kampagne</button>
    </div>
    <section class="karte k-kampagne">
      <div class="kopf"><div><h2>${esc(c.name)}</h2>${c.tone ? `<p class="klein">${esc(c.tone)}</p>` : ""}</div>
        <div class="zeile"><button class="zweit mini" id="k-bearb">✎ Bearbeiten</button></div></div>
      <nav class="k-reiter" role="tablist">${CAMP_TABS.filter(([k]) => profi() || k !== "material" || campTab === "material").map(([k, t]) => `<button role="tab" class="${(campTab === "orakel" ? "abenteuer" : campTab) === k ? "an" : ""}" data-tab="${k}">${t}</button>`).join("")}</nav>
      <div id="k-inhalt"></div>
    </section>`;
  $$("[data-kamp]", main).forEach((b) => (b.onclick = async () => {
    if (Camp.isActive(b.dataset.kamp)) return;
    try { await Camp.switchTo(b.dataset.kamp); campTab = "uebersicht"; updateNavCampaign(); toast(`„${state.campaign.name}“ ist jetzt aktiv.`); viewStart(main); }
    catch (e) { toast(errMsg(e), "fehler"); }
  }));
  // aktive Kampagne und aktiven Reiter in schmalen, wischbaren Leisten sichtbar machen
  for (const [bar, sel] of [[".k-leiste", ".k-chip.an"], [".k-reiter", "button.an"]]) {
    const box = $(bar, main), on = box && $(sel, box);
    if (on && on.offsetLeft + on.offsetWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - 12;
  }
  $("#k-neu").onclick = () => newCampaignDialog(main);
  $("#k-bearb").onclick = () => editCampaignDialog(main);
  $$(".k-reiter button", main).forEach((b) => (b.onclick = () => { campTab = b.dataset.tab; if (campTab === "welt") weltFilter = { typ: "", adv: "" }; if (campTab === "material") matSub = "mappe"; if (location.hash !== "#start") go("start"); else viewStart(main); }));
  const tab = { uebersicht: tabUebersicht, abenteuer: tabAbenteuer, orakel: tabOrakel, welt: tabWelt, charaktere: tabCharaktere, dokumente: tabDokumente, material: tabMaterial, notizen: tabNotizen }[campTab] || tabUebersicht;
  tab($("#k-inhalt"), main);
}

/** Auswahl „Auf welchem Regelwerk basiert die Kampagne?“ – fest eingebaute Systeme, eigene Bücher, anderes. */
function systemFelder(c = {}) {
  const docs = state.docs.filter((d) => d.chunks > 0 && d.kind === "regelwerk");
  const sel = c.system?.startsWith("k:") ? "doc:" + c.system.slice(2) : c.system || "";
  return `<fieldset class="system-wahl"><legend>Regelwerk</legend>
    <label>Auf welchem Regelwerk basiert die Kampagne? <select id="d-sys">
      <option value="">– noch nicht festgelegt –</option>
      <optgroup label="Fest eingebaut – ohne Buch nutzbar">${Object.values(SYSTEME).map((x) => `<option value="${x.id}" ${sel === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>
      ${docs.length ? `<optgroup label="Aus deiner Bibliothek">${docs.map((d) => `<option value="doc:${d.id}" ${sel === "doc:" + d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</optgroup>` : ""}
      <option value="frei" ${sel === "frei" ? "selected" : ""}>Anderes Regelwerk (Namen selbst eintragen)</option>
    </select></label>
    <label id="d-sys-buch-z" hidden>Dein Regelwerk-Buch dazu (optional, für Regelzitate der KI) <select id="d-sys-buch"><option value="">– keins –</option>${docs.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
    <label id="d-sys-name-z" hidden>Name des Regelwerks <input id="d-sys-name" value="${esc(c.system === "frei" ? c.systemName || "" : "")}" placeholder="z. B. Savage Worlds"></label>
    <p class="klein">Das Regelwerk bestimmt, wofür die Kampagne gebaut wird: Orakel, Charakter-Werkstatt und die KI richten sich danach. Du kannst es später unter „Bearbeiten“ ändern.</p></fieldset>`;
}
/** Zeigt je nach Auswahl die passenden Zusatzfelder. */
function systemFelderBinden(root) {
  const upd = () => {
    const v = $("#d-sys", root).value, docs = state.docs.some((d) => d.chunks > 0 && d.kind === "regelwerk");
    $("#d-sys-buch-z", root).hidden = !(SYSTEME[v] && docs);
    $("#d-sys-name-z", root).hidden = v !== "frei";
  };
  $("#d-sys", root).onchange = upd; upd();
}
/** Liest die Auswahl (vor dem ersten await aufrufen, solange das Fenster noch da ist). */
function systemAuswahl(root) {
  return { v: $("#d-sys", root).value, buch: $("#d-sys-buch", root)?.value || "", name: $("#d-sys-name", root)?.value.trim() || "" };
}
/** Schreibt die Auswahl in die (aktive) Kampagne und verknüpft ein gewähltes Buch. */
function systemSpeichern(a, c) {
  const link = (id) => { if (id) { c.docIds ||= []; if (!c.docIds.includes(id)) c.docIds.push(id); } };
  c.system = ""; c.systemName = "";
  if (!a.v) return;
  if (SYSTEME[a.v]) { c.system = a.v; c.systemName = SYSTEME[a.v].name; link(a.buch); }
  else if (a.v.startsWith("doc:")) { const id = a.v.slice(4), d = state.docs.find((x) => x.id === id); link(id); c.system = state.kataloge?.[id] ? "k:" + id : "doc:" + id; c.systemName = d?.name || ""; }
  else if (a.v === "frei") { c.system = "frei"; c.systemName = a.name || "Anderes Regelwerk"; }
}

function newCampaignDialog(main) {
  const books = state.docs.filter((d) => d.kind === "gamebook");
  const d = dialog(`
    <h3>Neue Kampagne</h3>
    <label>Name <input id="d-name" placeholder="z. B. Die Schatten von Kesselbruck"></label>
    ${systemFelder()}
    <p><b>Wie möchtest du starten?</b></p>
    <div class="k-wege">
      <label class="k-weg"><input type="radio" name="weg" value="leer" checked><b>Selbst bauen – mit Unterstützung</b><small>Du füllst Welt, Abenteuer und Sitzungen selbst. Werkzeuge und die KI helfen jederzeit auf Wunsch (Charakter-Werkstatt, „Fragen &amp; Suchen“, Vorbereitung).</small></label>
      <label class="k-weg"><input type="radio" name="weg" value="orakel"><b>Mit dem Orakel (KI-Planer)</b><small>Die KI entwirft Stimmung, Idee, Kampagnenbibel, Sitzungsplan und Vorlesetexte – du entscheidest bei jedem Schritt.</small></label>
      <label class="k-weg"><input type="radio" name="weg" value="gamebook" ${books.length ? "" : "disabled"}><b>Aus einem Gamebook</b><small>${books.length ? "Ein geladenes Abenteuer wird zur Grundlage." : "Noch keins geladen – Bibliothek → „Freie Regelwerke & Abenteuer“."}</small></label>
    </div>
    ${books.length ? `<label id="d-buch-z" hidden>Gamebook <select id="d-buch">${books.map((b) => `<option value="${b.id}">${esc(b.name)}${b.system ? " – " + esc(sysName(b.system)) : ""}</option>`).join("")}</select></label>` : ""}
    <p class="klein">Die bisherige Kampagne bleibt erhalten – du kannst jederzeit oben zurückwechseln.</p>`,
    async () => {
      const weg = d.querySelector("[name=weg]:checked").value, sys = systemAuswahl(d);
      const book = weg === "gamebook" ? state.docs.find((x) => x.id === $("#d-buch")?.value) : null;
      const name = $("#d-name").value.trim() || (book ? book.name.replace(/\.\w+$/, "") : "Neue Kampagne");
      await Camp.create({ name, tone: book ? `nach „${book.name}“` : "", pitch: book ? `Wir spielen das Abenteuer „${book.name}“ aus der Bibliothek.` : "" });
      systemSpeichern(sys, state.campaign); save();
      updateNavCampaign();
      campTab = "uebersicht";
      if (weg === "orakel") { toast(`„${name}“ angelegt – das Orakel legt los.`); go("orakel"); }
      else { toast(`„${name}“ angelegt.`); viewStart(main); }
    }, "Anlegen");
  systemFelderBinden(d);
  const buchSys = () => { const b = state.docs.find((x) => x.id === $("#d-buch", d)?.value), sel = $("#d-sys", d); if (b?.system && sel && !sel.value && [...sel.options].some((o) => o.value === b.system)) { sel.value = b.system; sel.dispatchEvent(new Event("change")); } };
  d.querySelectorAll("[name=weg]").forEach((r) => (r.onchange = () => { const z = d.querySelector("#d-buch-z"); if (z) z.hidden = r.value !== "gamebook" || !r.checked; if (r.value === "gamebook" && r.checked) buchSys(); }));
  $("#d-buch", d)?.addEventListener("change", buchSys);
}

function editCampaignDialog(main) {
  const c = state.campaign;
  const d = dialog(`
    <h3>Kampagne bearbeiten</h3>
    <label>Name <input id="d-name" value="${esc(c.name)}"></label>
    <label>Prämisse / Worum geht es? <textarea id="d-pitch" rows="3" placeholder="z. B. Ein Dorf am Rand des Finsterwalds wird von verschwundenen Kindern heimgesucht …">${esc(c.pitch)}</textarea></label>
    <label>Ton und Stil <input id="d-tone" value="${esc(c.tone)}" placeholder="z. B. Düstere Low-Fantasy, wenig Magie"></label>
    ${systemFelder(c)}
    <fieldset class="sicherheit"><legend>Absprachen der Gruppe (Lines &amp; Veils)</legend>
      <p class="klein">Gilt für jede KI-Antwort in dieser Kampagne – Assistent, Orakel, Handouts, KI-Spielleitung. Am besten in der Session Zero gemeinsam festlegen.</p>
      <label>Lines – kommt nie vor <input id="d-lines" value="${esc(c.safety?.lines || "")}" placeholder="z. B. Gewalt gegen Kinder, Spinnen"></label>
      <label>Veils – nur angedeutet, nie ausgespielt <input id="d-veils" value="${esc(c.safety?.veils || "")}" placeholder="z. B. Folter, Romantik im Detail"></label>
    </fieldset>
    <div class="zeile"><button type="button" class="zweit" id="d-export" title="Die Datei enthält die Kampagne, aber nicht die verknüpften Bücher – die gehören zur Bibliothek.">⬇ Als Datei sichern</button>
      <label class="datei zweit">⬆ Kampagne importieren<input type="file" id="d-import" accept=".json"></label>
      <button type="button" class="gefahr" id="d-loeschen">Löschen</button></div>`,
    () => { systemSpeichern(systemAuswahl(d), c); c.name = $("#d-name").value.trim() || "Ohne Namen"; c.pitch = $("#d-pitch").value; c.tone = $("#d-tone").value; c.safety = { lines: $("#d-lines").value.trim(), veils: $("#d-veils").value.trim() }; Camp.refreshMeta(); save(); updateNavCampaign(); viewStart(main); });
  systemFelderBinden(d);
  $("#d-export").onclick = async () => download(`kampagne-${c.name.replace(/[^\wäöüÄÖÜß-]+/g, "_")}.json`, JSON.stringify(await Camp.exportOne(c.id)), "application/json");
  $("#d-import").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await Camp.importOne(JSON.parse(await f.text())); d.close(); updateNavCampaign(); toast(`„${state.campaign.name}“ importiert und aktiv.`); viewStart(main); }
    catch (err) { toast(errMsg(err), "fehler"); }
  };
  $("#d-loeschen").onclick = async () => {
    if (!confirm(`Kampagne „${c.name}“ mit Welt, Sitzungen, Log, Chat, Handouts und Karten endgültig löschen?`)) return;
    await Camp.remove(c.id); d.close(); updateNavCampaign(); toast("Kampagne gelöscht."); viewStart(main);
  };
}

// ---------- Reiter: Übersicht ----------
/** Anzeigename des Regelwerks der Kampagne. */
const regelwerkName = (c) => (c.system ? c.systemName || SYSTEME[c.system]?.name || "" : "");
function tabUebersicht(el, main) {
  const c = state.campaign, o = Camp.oracle(), b = o?.bible;
  const nr = Camp.nextSession(), s = Camp.sessions().find((x) => x.nr === nr);
  const running = c.current === nr && c.current;
  el.innerHTML = `
    ${c.safety?.lines || c.safety?.veils ? `<p class="k-grenzen klein"><b>Absprachen:</b> ${c.safety.lines ? `nie: ${esc(c.safety.lines)}` : ""}${c.safety.lines && c.safety.veils ? " · " : ""}${c.safety.veils ? `nur angedeutet: ${esc(c.safety.veils)}` : ""}</p>` : `<p class="klein k-grenzen">Noch keine Absprachen zu Grenzen (Lines &amp; Veils) – unter „✎ Bearbeiten“ festlegen.</p>`}
    <p class="klein k-regelwerk">Regelwerk: <b>${esc(regelwerkName(c) || "noch nicht festgelegt")}</b> · <button class="mini zweit" id="k-regelwerk">${regelwerkName(c) ? "ändern" : "festlegen"}</button></p>
    ${Camp.adventures().length > 1 ? `<p class="klein k-abenteuer">Aktuelles Abenteuer: <b>${esc(Camp.activeAdv().titel)}</b> · <a href="#start" data-to-ab>alle Abenteuer</a></p>` : ""}
    <p class="k-praemisse">${c.pitch ? esc(c.pitch) : `<span class="klein">Noch keine Prämisse – unter „✎ Bearbeiten“ eintragen, dann kennt die KI den Rahmen.</span>`}</p>
    <div class="k-weiter ${running ? "laeuft" : ""}">
      <div><small>${running ? "Läuft gerade" : "Als Nächstes"}</small>
        <h3>${Camp.sessionLabel(nr)}${s?.titel ? `: ${esc(s.titel)}` : ""}</h3>
        ${s?.ziel ? `<p class="klein">${esc(s.ziel)}</p>` : ""}
        ${s?.prep ? `<p class="klein">✓ spielfertig ausgearbeitet</p>` : s?.plan ? `<p class="klein">geplant, noch nicht ausgearbeitet</p>` : ""}</div>
      <div class="zeile">${running
        ? `<button id="k-zur" class="or-haupt">▶ Zur Sitzung</button><button id="k-ende" class="zweit">■ Sitzung beenden</button>`
        : `<button id="k-weiter" class="or-haupt">▶ ${c.played?.length || state.log.length ? "Weiterspielen" : "Erste Sitzung starten"}</button>`}</div>
    </div>
    <div class="zeile">
      <span class="stat">${c.entities.length} in der Welt</span>
      <span class="stat">${c.played?.length || 0} gespielt</span>
      <span class="stat">${state.characters.length} Charaktere</span>
      <span class="stat">${state.handouts.length} Handouts</span>
      ${c.lastPlayed ? `<span class="stat">zuletzt ${dateDE(c.lastPlayed)}</span>` : ""}
    </div>
    ${b ? `<div class="k-bibel"><h3>${esc(b.titel)}</h3>
        <p><b>Gegenspieler:</b> ${esc(b.gegenspieler?.name || "")} – ${esc(b.gegenspieler?.ziel || "")}</p>
        <details><summary>Das Geheimnis (nur SL)</summary><p>${esc(b.geheimnis || "")}</p></details>
        <div class="zeile"><a class="knopf zweit" href="#orakel">Im Orakel öffnen</a>${o.sessions?.length ? `<span class="klein">${Object.keys(o.prep || {}).length} von ${o.sessions.length} Sitzungen ausgearbeitet</span>` : ""}</div></div>`
      : `<div class="k-start"><h3>Wie soll es weitergehen?</h3>
        <div class="k-wege">
          <a class="k-weg" href="#orakel"><b>Mit dem Orakel ausarbeiten</b><small>Stimmung, Idee, Bibel, Sitzungsplan und Vorlesetexte – du entscheidest bei jedem Schritt.</small></a>
          <a class="k-weg" href="#assistent"><b>Mit „KI fragen“</b><small>NSCs, Orte und Ideen erzeugen. Die KI fragt, was davon in die Kampagne soll.</small></a>
          <button class="k-weg" data-tab-go="welt"><b>Selbst eintragen</b><small>Unter „Welt“ NSCs, Orte und Fraktionen anlegen, unter „Notizen“ frei schreiben.</small></button>
        </div></div>`}`;
  $("#k-regelwerk", el)?.addEventListener("click", () => editCampaignDialog(main));
  $("[data-to-ab]", el)?.addEventListener("click", (e) => { e.preventDefault(); campTab = "abenteuer"; viewStart(main); });
  $("[data-tab-go]", el)?.addEventListener("click", () => { campTab = "welt"; viewStart(main); });
  $("#k-weiter")?.addEventListener("click", () => { Camp.startSession(nr); toast(`${Camp.sessionLabel(nr)} läuft. Gutes Spiel!`); (livePicked = true, go("live")); });
  $("#k-zur")?.addEventListener("click", () => (livePicked = true, go("live")));
  $("#k-ende")?.addEventListener("click", () => finishSession(nr, main));
}

// ---------- Reiter: Abenteuer ----------
let abSub = "liste"; // Unterreiter im Reiter „Abenteuer“: „liste“ oder „neu“
/** Zur Abenteuer-Ansicht der Kampagne (auch von anderen Seiten aus); sub = "neu" öffnet gleich „Neues Abenteuer“. */
function zuAbenteuern(main, sub = "liste") { campTab = "abenteuer"; abSub = sub; if (location.hash === "#start") viewStart(main); else go("start"); }
const abSubNav = () => `<nav class="k-reiter ab-sub" aria-label="Abenteuer"><button data-absub="liste" class="${abSub === "liste" ? "an" : ""}">Meine Abenteuer</button><button data-absub="neu" id="ab-neu" class="${abSub === "neu" ? "an" : ""}">＋ Neues Abenteuer</button></nav>`;

/** Formular „Neues Abenteuer“ (leer, mit dem Orakel oder aus einem Buch) – liegt im Reiter Abenteuer. */
function adventureForm(el, main) {
  const first = Camp.adventures().length === 0;
  const books = state.docs.filter((d) => d.chunks > 0).sort((x, y) => (y.kind === "abenteuer") - (x.kind === "abenteuer"));
  const lesbar = (d) => !(d.scan?.pending?.length);
  el.innerHTML = `
    <section class="ab-formular">
    <h3>Neues Abenteuer</h3>
    <label>Titel <input id="d-name" placeholder="z. B. Der Rabenfluch (leer lassen bei „Aus einem Buch“)"></label>
    <div class="k-wege">
      <label class="k-weg"><input type="radio" name="weg" value="leer" checked><b>Leer anlegen</b><small>Du planst und schreibst selbst – oder nutzt die Vorbereitung in 8 Schritten.</small></label>
      <label class="k-weg"><input type="radio" name="weg" value="orakel"><b>Mit dem Orakel</b><small>Stimmung, Idee, Bibel, Sitzungsplan und Vorlesetexte – für dieses Abenteuer.</small></label>
      <label class="k-weg"><input type="radio" name="weg" value="buch" ${books.some(lesbar) ? "" : "disabled"}><b>Aus einem Buch</b><small>${books.some(lesbar) ? "Ein geladenes Abenteuerbuch wird ausgewertet: Bibel, NSCs, Orte und Sitzungsplan. Die Kosten siehst du vorher." : "Dafür zuerst ein Buch laden (Kampagnen → Dokumente oder Bibliothek)."}</small></label>
    </div>
    <div id="d-buch" hidden>
      <label>Buch <select id="d-doc">${books.map((x) => `<option value="${x.id}" ${lesbar(x) ? "" : "disabled"}>${esc(x.name)}${x.kind === "abenteuer" ? " (Abenteuer)" : ""}${lesbar(x) ? "" : " – Scan noch nicht gelesen"}</option>`).join("")}</select></label>
      <label>Wie viele Sitzungen? <input id="d-n" type="number" min="1" max="15" value="4" style="width:5em"></label>
      <p id="d-schaetz" class="klein"></p>
    </div>
    <label class="klein"><input type="checkbox" id="d-aufb" ${first ? "" : "checked"}> Baut auf den früheren Abenteuern auf (die KI kennt deren Rückblick)</label>
    <div class="zeile"><button id="af-ok">Anlegen</button><button id="af-abbr" class="zweit">Abbrechen</button></div>
    </section>`;
  $("#af-abbr", el).onclick = () => { abSub = "liste"; viewStart(main); };
  $("#af-ok", el).onclick = () => {
    const weg = el.querySelector("[name=weg]:checked").value;
    if (weg === "buch") return adventureFromBook(main, { docId: $("#d-doc", el).value, n: Number($("#d-n", el).value), titel: $("#d-name", el).value.trim(), aufbauend: $("#d-aufb", el).checked });
    const a = Camp.addAdventure({ titel: $("#d-name", el).value, aufbauend: $("#d-aufb", el).checked });
    Camp.refreshMeta(); save(); abSub = "liste";
    if (weg === "orakel") { toast(`„${a.titel}“ angelegt – das Orakel legt los.`); go("orakel"); }
    else { toast(`„${a.titel}“ angelegt.`); zuAbenteuern(main); }
  };
  // Kostenschätzung für das gewählte Buch
  const schaetzen = async () => {
    const box = $("#d-buch", el); box.hidden = el.querySelector("[name=weg]:checked").value !== "buch";
    if (box.hidden) return;
    const id = $("#d-doc", el).value, n = Math.max(1, Math.min(15, Number($("#d-n", el).value) || 4));
    const doc = state.docs.find((x) => x.id === id), parts = await bookParts(id), est = bookEstimate(parts, n);
    if ($("#d-doc", el)?.value !== id || !$("#d-schaetz", el)) return;
    $("#d-schaetz", el).innerHTML = `${doc.pages || "?"} Seiten, ${est.parts} Abschnitte, ${est.requests} KI-Anfragen. ${est.usd ? `<b>Geschätzte Kosten: ${Costs.usd(est.usd[0])} bis ${Costs.usd(est.usd[1])}</b> (Lesemodell für die Abschnitte, dein Modell für Bibel und Plan).` : "Beim kostenlosen Anbieter zählen Tageslimits; das kann dauern."}`;
  };
  el.addEventListener("change", (e) => { if (e.target.name === "weg" || e.target.id === "d-doc" || e.target.id === "d-n") schaetzen(); });
  const erstes = books.find(lesbar); if (erstes) { $("#d-doc", el).value = erstes.id; $("#d-n", el).value = Math.max(1, Math.min(8, Math.round((erstes.pages || 40) / 12))); }
}

/** Ein Buch auswerten und als Abenteuer anlegen – mit Fortschritt und Abbruch. Bei Abbruch oder Fehler bleibt nichts zurück. */
async function adventureFromBook(main, { docId, n, titel, aufbauend }) {
  const doc = state.docs.find((x) => x.id === docId);
  if (!doc) return toast("Das Buch gibt es nicht mehr.", "warn");
  if (needKey()) return;
  const parts = await bookParts(docId), est = bookEstimate(parts, n);
  if (!confirm(`„${doc.name}“ auswerten?\n\n${est.parts} Abschnitte, ${est.requests} KI-Anfragen${est.usd ? `, geschätzt ${Costs.usd(est.usd[0])} bis ${Costs.usd(est.usd[1])}` : ""}.\nDas Ergebnis wird als neues Abenteuer mit ${n} Sitzung${n === 1 ? "" : "en"} angelegt. Du kannst jederzeit abbrechen; dann bleibt nichts zurück (bereits gelaufene Anfragen werden trotzdem berechnet).`)) return;
  // Ein leeres einziges Abenteuer wird genutzt, sonst ein neues angelegt
  const advs = Camp.adventures(), alt = advs.length === 1 && !advs[0].oracle && !Camp.nrsOf(advs[0].id).length && !(advs[0].rueckblick || "").trim() ? advs[0] : null;
  const a = alt || Camp.addAdventure({ titel: titel || doc.name, aufbauend });
  const o = oracleForBook(docId, n); a.oracle = o;
  const dlg = document.createElement("dialog");
  dlg.innerHTML = `<form method="dialog"><h3>„${esc(doc.name)}“ wird ausgewertet</h3><p class="klein" id="bk-status">Startet …</p><div class="zeile rechts"><button value="abbrechen" class="zweit" id="bk-abbruch">Abbrechen</button></div></form>`;
  document.body.appendChild(dlg); dlg.showModal();
  const ctrl = new AbortController(), stop = (e) => { e?.preventDefault(); ctrl.abort(); $("#bk-status", dlg).textContent = "Bricht ab …"; };
  $("#bk-abbruch", dlg).onclick = stop; dlg.addEventListener("cancel", stop);
  try {
    const r = await fillFromBook(o, docId, { signal: ctrl.signal, onProgress: (t) => { const el = $("#bk-status", dlg); if (el) el.textContent = t; } });
    a.titel = titel || o.bible.titel; if (!alt) a.aufbauend = !!aufbauend;
    Camp.setActive(a.id); Camp.refreshMeta(); save(); dlg.remove();
    toast(`„${a.titel}“ ist fertig: ${o.sessions.length} Sitzungen geplant${r.ausgelassen ? `, ${r.ausgelassen} Abschnitt(e) ließen sich nicht lesen` : ""}. NSCs und Orte stehen in der Welt.`);
    go("orakel");
  } catch (e) {
    dlg.remove();
    if (alt) a.oracle = null; else Camp.removeAdventure(a.id);
    Camp.refreshMeta(); save();
    toast(ctrl.signal.aborted ? "Abgebrochen – es wurde nichts angelegt." : errMsg(e), ctrl.signal.aborted ? "info" : "fehler");
    zuAbenteuern(main);
  }
}

/** Rückblick eines Abenteuers von der KI schreiben lassen – aus Zusammenfassungen und Notizen seiner Sitzungen. */
async function writeRueckblick(a) {
  const nrs = Camp.nrsOf(a.id);
  const sums = state.summaries.filter((x) => nrs.includes(x.session)).map((x) => `${Camp.sessionLabel(x.session)}: ${x.text}`).join("\n\n");
  const notes = state.log.filter((l) => nrs.includes(l.session) && l.text !== "*Sitzung begonnen*").map((l) => `- (S${l.session}) ${l.text}`).join("\n").slice(-6000);
  if (!sums && !notes) throw new Error("In diesem Abenteuer gibt es noch keine Zusammenfassungen oder Notizen.");
  return ask({
    system: systemPrompt(memoryContext(3000)), effort: "low", maxTokens: 1500,
    messages: [{ role: "user", content: `Schreibe einen Rückblick auf das Abenteuer „${a.titel}“ für die Spielleitung, höchstens 250 Wörter, sachlich: Was ist geschehen? Welche Entscheidungen der Gruppe hatten Folgen? Was hat sich in der Welt verändert (NSCs, Orte, Fraktionen)? Was ist offen geblieben? Nur Fakten aus dem Material, nichts erfinden.\n\n${sums}${notes ? `\n\nNOTIZEN:\n${notes}` : ""}` }],
  });
}

function tabAbenteuer(el, main) {
  const bindSub = () => $$("[data-absub]", el).forEach((b) => (b.onclick = () => { abSub = b.dataset.absub; viewStart(main); }));
  if (abSub === "neu") { el.innerHTML = `${abSubNav()}<div id="af"></div>`; bindSub(); adventureForm($("#af", el), main); return; }
  const advs = Camp.adventures(), sess = Camp.sessions(), act = Camp.activeAdv();
  el.innerHTML = `${abSubNav()}
    <p class="klein">Eine Kampagne besteht aus einem oder mehreren Abenteuern. Jedes hat sein eigenes Orakel (Plan und Ausarbeitung), eigene Dokumente und einen Rückblick. Spätere Abenteuer können auf frühere aufbauen – oder eigenständig sein.</p>
    <div id="k-ende-box"></div>
    ${advs.map((a, i) => {
      const ss = sess.filter((x) => x.adv === a.id), played = ss.filter((x) => x.status === "gespielt").length, docs = (a.docIds || []).filter((id) => state.docs.some((d) => d.id === id)).length;
      return `<article class="abenteuer ${a === act ? "aktiv" : ""}" data-adv="${a.id}">
        <header><input class="ab-titel" value="${esc(a.titel)}" aria-label="Titel des Abenteuers"><span class="tag">${a.status === "fertig" ? "abgeschlossen" : "läuft"}</span>${a === act ? `<span class="tag ab-aktiv">hier wird gearbeitet</span>` : ""}</header>
        <p class="klein">${ss.length ? `${played} von ${ss.length} Sitzungen gespielt` : "Noch keine Sitzungen"}${a.oracle?.bible ? ` · Orakel: ${esc(a.oracle.bible.titel)}` : ""}</p>
        ${(() => { const es = state.campaign.entities.filter((e) => e.adv === a.id), n = (t) => es.filter((e) => e.type === t).length; return es.length ? `<p class="klein ab-welt">Welt: <button class="mini zweit" data-welt="nsc">NSCs (${n("nsc")})</button> <button class="mini zweit" data-welt="ort">Orte (${n("ort")})</button> <button class="mini zweit" data-welt="">Alles (${es.length})</button></p>` : ""; })()}
        ${i ? `<label class="klein ab-aufb"><input type="checkbox" data-aufb ${a.aufbauend ? "checked" : ""}> Baut auf den früheren Abenteuern auf – die KI kennt deren Rückblick</label>` : ""}
        <div class="zeile">
          ${a === act ? "" : `<button class="zweit mini" data-ab-aktiv>Hier arbeiten</button>`}
          <button class="zweit mini" data-ab-orakel title="Den Plan dieses Abenteuers im Orakel ansehen und ändern">Plan im Orakel bearbeiten</button>
          <button class="zweit mini" data-ab-fertig>${a.status === "fertig" ? "Wieder öffnen" : "Abschließen"}</button>
          ${advs.length > 1 ? `<button class="zweit mini" data-ab-del>Löschen</button>` : ""}
        </div>
        <details class="ab-sitzungen" ${a === act || advs.length < 2 || ss.some((x) => x.nr === openSession) ? "open" : ""}><summary>Sitzungen (${ss.length})</summary><div class="ab-sitz-panel"></div></details>
        <details class="ab-rueck" ${a.rueckblick ? "open" : ""}><summary>Rückblick für spätere Abenteuer</summary>
          <textarea rows="5" data-rueck placeholder="Was geschah, welche Entscheidungen hatten Folgen, was ist offen? Du kannst es selbst schreiben oder von der KI schreiben lassen.">${esc(a.rueckblick || "")}</textarea>
          <div class="zeile"><button class="zweit mini" data-ab-rueck>Von der KI schreiben</button></div></details>
        <details class="ab-dok"><summary>Dokumente dieses Abenteuers (${docs})</summary><div class="ab-dok-panel"></div></details>
      </article>`;
    }).join("")}`;
  bindSub();
  $$("article.abenteuer", el).forEach((art) => {
    const a = Camp.advById(art.dataset.adv);
    $(".ab-titel", art).addEventListener("change", (e) => { a.titel = e.target.value.trim() || a.titel; save(); });
    $$("[data-welt]", art).forEach((b) => (b.onclick = () => { weltFilter = { typ: b.dataset.welt, adv: a.id }; campTab = "welt"; viewStart(main); }));
    $("[data-aufb]", art)?.addEventListener("change", (e) => { a.aufbauend = e.target.checked; save(); });
    $("[data-rueck]", art).addEventListener("input", (e) => { a.rueckblick = e.target.value; save(); });
    $("[data-ab-aktiv]", art)?.addEventListener("click", () => { Camp.setActive(a.id); viewStart(main); });
    $("[data-ab-orakel]", art).addEventListener("click", () => { Camp.setActive(a.id); go("orakel"); });
    $("[data-ab-del]", art)?.addEventListener("click", () => {
      if (!confirm(`Abenteuer „${a.titel}“ löschen? Plan, Ausarbeitung und Dokumentzuordnung gehen verloren. Log, Zusammenfassungen und die Welt bleiben erhalten.`)) return;
      Camp.removeAdventure(a.id); Camp.refreshMeta(); viewStart(main);
    });
    $("[data-ab-rueck]", art).addEventListener("click", async (e) => {
      if (needKey()) return; const btn = e.currentTarget; btn.disabled = true; btn.textContent = "Schreibt …";
      try { a.rueckblick = await writeRueckblick(a); save(); viewStart(main); } catch (err) { toast(errMsg(err), "warn"); btn.disabled = false; btn.textContent = "Von der KI schreiben"; }
    });
    $("[data-ab-fertig]", art).addEventListener("click", async () => {
      if (a.status === "fertig") { a.status = "aktiv"; save(); return viewStart(main); }
      a.status = "fertig"; save();
      if (!a.rueckblick?.trim() && hasKey() && confirm(`„${a.titel}“ ist abgeschlossen. Soll die KI einen Rückblick schreiben, damit spätere Abenteuer wissen, was geschah?`)) {
        try { a.rueckblick = await writeRueckblick(a); save(); } catch (err) { toast(errMsg(err), "warn"); }
      }
      viewStart(main);
    });
    docPanel($(".ab-dok-panel", art), a);
    sessionsPanel($(".ab-sitz-panel", art), main, a);
  });
}

// ---------- Sitzungen eines Abenteuers (liegen in der Karte des Abenteuers) ----------
function sessionsPanel(el, main, adv) {
  const c = state.campaign, o = adv.oracle;
  const all = Camp.sessions();
  const list = all.filter((x) => x.adv === adv.id);
  // Ohne Plan und Log gibt es trotzdem eine erste Sitzung – so kann man sofort mitschreiben (nur im aktiven Abenteuer, sonst gäbe es dieselbe Nummer doppelt)
  if (!all.length && adv.id === Camp.activeAdv().id) list.push({ nr: Camp.nextNr(), adv: adv.id, titel: "", ziel: "", plan: null, prep: null, log: [], summary: "", status: "geplant" });
  if (!openSession || !all.some((x) => x.nr === openSession)) openSession = c.current || Camp.nextSession();
  const STATUS = { geplant: "geplant", laeuft: "▶ läuft", gespielt: "✓ gespielt" };
  el.innerHTML = `
    <div class="zeile"><button class="zweit mini" data-s-neu="${adv.id}">＋ Sitzung anlegen</button>${o?.sessions?.length ? "" : `<a href="#orakel" class="klein" data-orakel-adv>Sitzungsplan vom Orakel erstellen lassen →</a>`}</div>
    ${list.length ? list.map((s) => {
      const prev = Camp.prevSummary(s.nr);
      return `
      <details class="k-sitzung s-${s.status}" data-nr="${s.nr}" ${s.nr === openSession ? "open" : ""}>
        <summary><span class="k-status">${STATUS[s.status]}</span><b>${Camp.sessionLabel(s.nr, { kurz: true })}</b>${s.titel ? ` · ${esc(s.titel)}` : ""}${s.status !== "gespielt" && (s.prep || c.liveTexts?.[s.nr]?.length || p8(s.nr)?.start) ? `<span class="k-bereit">spielbereit</span>` : ""}</summary>
        <div class="k-sitzung-inhalt">
          <div class="zeile"><button class="${s.status === "gespielt" ? "zweit" : "or-haupt"}" data-live="${s.nr}">Im Live-Modus öffnen</button></div>
          ${s.ziel ? `<p class="klein"><b>Ziel:</b> ${esc(s.ziel)}</p>` : ""}
          ${s.status !== "gespielt" ? `<section class="vorbereiten"><h4>Sitzung vorbereiten – zwei Wege</h4>
            <div class="weg"><b>Mit der KI ausarbeiten</b><small>Fertiges Skript mit Vorlesetexten, Proben, Dialogen und Handouts nach dem Plan.</small>${s.prep ? `<span class="tag">✓ ausgearbeitet</span>` : s.plan ? `<button class="zweit" data-ausarbeiten="${s.nr}">Mit KI ausarbeiten</button>` : `<small>Dafür braucht die Sitzung einen Plan (im Orakel erstellen).</small>`}</div>
            <div class="weg"><b>Selbst vorbereiten</b><small>Acht kurze Schritte (Einstieg, Szenen, Geheimnisse, Orte, NSCs …). Die KI kann einzelne Felder füllen.</small>${prep8Editor(s.nr)}</div></section>` : ""}
          ${s.summary ? `<h3>Was in dieser Sitzung geschah</h3><div class="md">${md(s.summary)}</div>` : ""}
          ${!s.prep && prev ? `<h3>Was bisher geschah</h3>${OracleBox(prev.text)}` : ""}
          ${!s.prep && s.plan ? `<ul>${(s.plan.szenen || []).map((x) => `<li><b>${esc(x.titel)}</b> – ${esc(x.beschreibung || "")}</li>`).join("")}</ul>` : ""}
          ${werkbankHTML(s)}
          ${s.prep ? `<details class="or-szene"><summary>Ausarbeitung ansehen: Proben, Dialoge, Handouts, Begegnungen</summary>${prepSection(o, s.plan, { kompakt: true })}</details>` : ""}
          <h3>Log</h3>
          <ul class="logliste">${s.log.map((l) => `<li><span class="zeit">${new Date(l.ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</span><div class="md">${md(l.text)}</div></li>`).join("") || '<li class="leer">Noch keine Einträge.</li>'}</ul>
          <div class="zeile"><input data-log="${s.nr}" placeholder="Was ist passiert? (Enter speichert)"><button class="zweit" data-log-add="${s.nr}">+</button></div>
          ${s.log.some((l) => l.text !== "*Sitzung begonnen*") ? `<div class="zeile"><button class="zweit mini" data-sum="${s.nr}">${s.summary ? "Zusammenfassung neu schreiben" : "„Was bisher geschah“ schreiben"}</button><button class="zweit mini" data-welt="${s.nr}">Neues für die Welt vorschlagen</button></div><div class="md" data-ausgabe="${s.nr}"></div>` : ""}
        </div>
      </details>`; }).join("") : `<p class="klein">Noch keine Sitzungen.</p>`}`;
  $("[data-orakel-adv]", el)?.addEventListener("click", () => Camp.setActive(adv.id));
  $$("[data-s-neu]", el).forEach((b) => (b.onclick = () => {
    const advId = b.dataset.sNeu, nr = Camp.nextNr();
    const d = dialog(`<h3>${Camp.sessionLabel(nr, { kurz: true, adv: advId })} anlegen</h3><label>Titel <input id="d-titel" placeholder="z. B. Ankunft in Kesselbruck"></label><label>Ziel / Notiz <textarea id="d-ziel" rows="3"></textarea></label>`,
      () => { openSession = Camp.addSession(advId, { titel: $("#d-titel").value.trim(), ziel: $("#d-ziel").value.trim() }); Camp.refreshMeta(); viewStart(main); }, "Anlegen");
    d.querySelector("#d-titel").focus();
  }));
  $$("details.k-sitzung", el).forEach((d) => d.addEventListener("toggle", () => { if (d.open) openSession = Number(d.dataset.nr); }));
  $$("[data-start]", el).forEach((b) => (b.onclick = () => { const nr = Number(b.dataset.start); Camp.startSession(nr); openSession = nr; toast(`▶ ${Camp.sessionLabel(nr)} läuft.`); viewStart(main); }));
  $$("[data-or6]", el).forEach((a) => (a.onclick = () => { const nr = Number(a.closest("details").dataset.nr), adv = Camp.advOf(nr); Camp.setActive(adv.id); if (adv.oracle) { adv.oracle.step = 6; save(); } }));
  const addLog = (nr) => { const i = $(`[data-log="${nr}"]`, el); const t = i.value.trim(); if (!t) return; state.log.push({ id: uid(), session: nr, text: t, ts: Date.now() }); save(); openSession = nr; viewStart(main); };
  $$("[data-log]", el).forEach((i) => i.addEventListener("keydown", (e) => e.key === "Enter" && addLog(Number(i.dataset.log))));
  $$("[data-log-add]", el).forEach((b) => (b.onclick = () => addLog(Number(b.dataset.logAdd))));
  $$("[data-sum]", el).forEach((b) => (b.onclick = async () => {
    if (needKey()) return; const nr = Number(b.dataset.sum); b.disabled = true;
    try { await summarizeSession(nr, $(`[data-ausgabe="${nr}"]`, el)); openSession = nr; viewStart(main); } catch { b.disabled = false; }
  }));
  $$("[data-welt]", el).forEach((b) => (b.onclick = async () => {
    if (needKey()) return; const nr = Number(b.dataset.welt), out = $(`[data-ausgabe="${nr}"]`, el); b.disabled = true;
    out.innerHTML = '<p class="denkt">Die KI liest das Log …</p>';
    try { const items = await extractWorld(nr); if (items.length) showProposals(out, items, { session: nr }); else out.innerHTML = '<p class="klein">Nichts Neues für die Welt gefunden.</p>'; }
    catch (e) { out.innerHTML = ""; toast(errMsg(e), "fehler"); }
    b.disabled = false;
  }));
  bindWerkbank(el, (nr) => { openSession = nr; viewStart(main); });
  $$("[data-live]", el).forEach((b) => (b.onclick = () => { state.campaign.liveNr = Number(b.dataset.live); save(); (livePicked = true, go("live")); }));
  $$("[data-ausarbeiten]", el).forEach((b) => (b.onclick = async () => {
    if (needKey()) return; const nr = Number(b.dataset.ausarbeiten), orc = Camp.oracleOfNr(nr), plan = orc.sessions.find((x) => x.nr === nr);
    b.disabled = true; b.textContent = "Wird ausgearbeitet …";
    try { await genPrep(orc, plan); toast(`${Camp.sessionLabel(nr)} ist ausgearbeitet.`); openSession = nr; viewStart(main); }
    catch (e) { toast(errMsg(e), "fehler"); b.disabled = false; b.textContent = "Mit KI ausarbeiten"; }
  }));
  bindPrep8(el, (nr) => { openSession = nr; viewStart(main); setTimeout(() => { const d = $(`details.k-sitzung[data-nr="${nr}"] .k-prep8`); if (d) d.open = true; }, 0); });
  if (o) bindPrep(el, o, oracleCtx());
  else $$("[data-sprich], [data-zeig]", el).length && bindPrep(el, { prep: {}, sessions: [] }, oracleCtx());
  $(`details.k-sitzung[open]`, el)?.scrollIntoView({ block: "nearest" });
}

/** Sitzung beenden: als gespielt markieren, auf Wunsch Zusammenfassung und Vorschläge für die Welt. */
async function finishSession(nr, main) {
  Camp.endSession(nr);
  openSession = nr; campTab = "abenteuer"; viewStart(main);
  const entries = state.log.filter((l) => l.session === nr && l.text !== "*Sitzung begonnen*");
  if (!entries.length) return toast(`✓ ${Camp.sessionLabel(nr)} beendet.`);
  if (!hasKey()) return toast(`✓ ${Camp.sessionLabel(nr)} beendet. Mit KI-Zugang schreibt die App hier auch die Zusammenfassung.`);
  if (!confirm(`${Camp.sessionLabel(nr)} beendet. Soll die KI aus dem Log eine Zusammenfassung schreiben und vorschlagen, was sich in der Welt geändert hat?`)) return;
  const box = $("#k-ende-box");
  box.innerHTML = `<section class="k-ende"><h3>${Camp.sessionLabel(nr)}: Zusammenfassung</h3><div class="md" id="k-ende-text"></div><div id="k-ende-vorschlag"></div></section>`;
  box.scrollIntoView({ block: "start" });
  try {
    await summarizeSession(nr, $("#k-ende-text"));
    $("#k-ende-vorschlag").innerHTML = '<p class="denkt">Die KI prüft, was sich in der Welt geändert hat …</p>';
    const items = await extractWorld(nr);
    const done = () => { if (location.hash === "#start" && campTab === "abenteuer") viewStart(main); };
    if (!items.length) { $("#k-ende-vorschlag").innerHTML = '<p class="klein">Keine neuen Einträge für die Welt gefunden.</p>'; return; }
    showProposals($("#k-ende-vorschlag"), items, { onDone: done, session: nr });
  } catch (e) { toast(errMsg(e), "fehler"); }
}

// ---------- Reiter: Welt (das bisherige Kampagnengedächtnis) ----------
function tabWelt(el) {
  const c = state.campaign;
  el.innerHTML = `
    <div class="kopf"><p class="klein">Das Nachschlagewerk eurer Kampagne – kostenlos, ohne KI. Alles hier bekommt die KI bei jeder Anfrage automatisch mit.</p>
      <div><button id="e-neu">+ Eintrag</button></div></div>
    <div id="e-chips" class="e-chips" role="group" aria-label="Typ"></div>
    <div class="zeile"><input id="e-filter" placeholder="Suchen …">
      ${Camp.adventures().length > 1 ? `<select id="e-adv" aria-label="Abenteuer"><option value="">Alle Abenteuer</option>${Camp.adventures().map((a) => `<option value="${a.id}" ${a.id === weltFilter.adv ? "selected" : ""}>${esc(a.titel)}</option>`).join("")}</select>` : ""}</div>
    <div id="e-liste" class="eintraege"></div>
    <details class="gedaechtnis-hilfe"><summary>Wie füllt es sich? Was gehört hinein?</summary>
      <ul>
        <li><b>Die KI fragt:</b> Unter Antworten des Assistenten und nach „Sitzung beenden“ erscheint „In die Kampagne übernehmen?“ – nichts landet ohne deinen Klick hier. Das Orakel trägt die Welt ein, sobald du die Kampagnenbibel annimmst.</li>
        <li><b>Von Hand</b> mit „+ Eintrag“: alles, was die Gruppe erlebt oder versprochen hat. Eigene Einträge überschreibt die KI nie.</li>
        <li><b>Typen:</b> NSC · Ort · Fraktion · offener Faden (ungelöste Rätsel, Versprechen, Spuren) · Gegenstand · Notiz.</li>
        <li><b>Geheimnisse</b> dürfen hinein (z. B. „Geheimnis (nur SL): …“) – Handouts und KI-Spielleitung verraten sie den Spielern nicht.</li>
        <li><b>Tipp:</b> Die KI liest höchstens ca. 9.000 Zeichen, die neuesten Einträge zuerst. Erledigtes löschen oder zusammenfassen hält sie scharf.</li>
      </ul>
    </details>`;
  const advs = Camp.adventures();
  const list = () => {
    const f = $("#e-filter").value.toLowerCase(), t = weltFilter.typ, av = weltFilter.adv;
    const basis = c.entities.filter((e) => (!av || e.adv === av) && (!f || (e.name + e.text).toLowerCase().includes(f)));
    const CHIPS = [["", "Alle"], ["nsc", "NSCs"], ["ort", "Orte"], ["fraktion", "Fraktionen"], ["faden", "Fäden"], ["gegenstand", "Gegenstände"], ["notiz", "Notizen"]];
    $("#e-chips").innerHTML = CHIPS.map(([k, n]) => { const z = k ? basis.filter((e) => e.type === k).length : basis.length; return !k || z || k === t ? `<button class="chip ${k === t ? "an" : ""}" data-typ="${k}" aria-pressed="${k === t}">${n} <span class="klein">${z}</span></button>` : ""; }).join("");
    $$("#e-chips [data-typ]").forEach((b) => (b.onclick = () => { weltFilter.typ = b.dataset.typ; list(); }));
    const items = c.entities.filter((e) => (!t || e.type === t) && (!av || e.adv === av) && (!f || (e.name + e.text).toLowerCase().includes(f)));
    $("#e-liste").innerHTML = items.length
      ? items.slice().reverse().map((e) => `
        <article class="eintrag" data-id="${e.id}">
          <header><span class="tag t-${e.type}">${ENTITY_TYPES[e.type] || e.type}</span><b>${esc(e.name)}</b>${advs.length > 1 && e.adv && Camp.advById(e.adv) ? `<span class="tag adv-tag" title="${e.nur ? "nur in diesem Abenteuer – die KI kennt den Eintrag in anderen nicht" : "aus diesem Abenteuer"}">${e.nur ? "nur: " : ""}${esc(Camp.advById(e.adv).titel)}</span>` : ""}${e.src ? `<span class="herkunft" title="${e.src === "ki" ? "von der KI" : "selbst eingetragen"}">${e.src === "ki" ? "KI" : "eigen"}</span>` : ""}
          <span class="aktionen"><button class="mini" data-act="edit" title="Bearbeiten">✎</button><button class="mini" data-act="del" title="Löschen">✕</button></span></header>
          <div class="md">${md(e.text)}</div>
        </article>`).join("")
      : '<p class="leer">Noch leer – die KI weiß also noch nichts über eure Kampagne. Übernimm NSCs und Orte aus dem Assistenten oder dem Orakel oder lege selbst einen Eintrag an.</p>';
  };
  list();
  $("#e-filter").addEventListener("input", list);
  $("#e-adv")?.addEventListener("change", (e) => { weltFilter.adv = e.target.value; list(); });
  $("#e-neu").onclick = () => editEntity(null, list);
  $("#e-liste").addEventListener("click", (ev) => {
    const btn = ev.target.closest("button"); if (!btn) return;
    const id = btn.closest(".eintrag").dataset.id;
    if (btn.dataset.act === "del" && confirm("Eintrag löschen?")) { c.entities = c.entities.filter((e) => e.id !== id); save(); list(); }
    if (btn.dataset.act === "edit") editEntity(c.entities.find((e) => e.id === id), list);
  });
}

// ---------- Reiter: Spieler ----------
/** Charaktere aus einer anderen Kampagne als Kopie übernehmen. */
function kopiereCharaktere(main) {
  const others = state.campaigns.filter((m) => !Camp.isActive(m.id));
  (async () => {
    const d = dialog(`<h3>Charaktere übernehmen</h3><label>Aus Kampagne <select id="d-von">${others.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></label><div id="d-liste" class="k-auswahl"></div>`, async () => {
      const src = await Camp.data($("#d-von").value);
      const ids = $$("#d-liste input:checked", d).map((i) => i.value);
      const picked = (src?.characters || []).filter((x) => ids.includes(x.id)).map((x) => ({ ...JSON.parse(JSON.stringify(x)), id: uid() }));
      state.characters.push(...picked); save(); toast(`${picked.length} Charakter(e) übernommen – als Kopie, das Original bleibt unverändert.`); viewStart(main);
    }, "Übernehmen");
    const fill = async () => {
      const src = await Camp.data($("#d-von").value);
      $("#d-liste").innerHTML = (src?.characters || []).map((x) => `<label><input type="checkbox" value="${x.id}" checked> ${esc(x.data?.name || x.name || "Ohne Namen")}</label>`).join("") || '<p class="klein">Dort gibt es keine Charaktere.</p>';
    };
    $("#d-von").onchange = fill; fill();
  })();
}


// ======================================================================
// Dokumente: Rollen, Tabelle, eingescannte Bücher lesen
// ======================================================================
const kindOptions = (sel) => Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(v)}</option>`).join("");
/** Auswahl „gehört zu Regelwerk“ für Abenteuer und Erweiterungen: eingebaute Systeme, eigene Regelbücher, anderes. */
const sysOptionen = (sel) => `<option value="">– unbekannt –</option>${Object.values(SYSTEME).map((x) => `<option value="${x.id}" ${sel === x.id ? "selected" : ""}>${esc(x.name.replace(/ \(.*$/, ""))}</option>`).join("")}${state.docs.filter((x) => x.kind === "regelwerk").map((x) => `<option value="doc:${x.id}" ${sel === "doc:" + x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}`;
const sysName = (v) => (!v ? "" : SYSTEME[v] ? SYSTEME[v].name.replace(/ \(.*$/, "") : state.docs.find((x) => "doc:" + x.id === v)?.name || "");
function docRow(d, { bib = false, linked = false } = {}) {
  const sc = d.scan;
  const status = sc
    ? `<br><small class="scan-status">Eingescannt: ${scanDone(d)} von ${sc.total} Seiten gelesen${sc.failed.length ? `, ${sc.failed.length} fehlgeschlagen` : ""}</small>`
    : d.scanned ? `<br><small class="klein">per KI gelesen</small>` : "";
  return `<tr data-id="${d.id}"><td>${esc(d.name)}${status}</td>
    <td><select data-kind aria-label="Rolle">${kindOptions(d.kind)}</select>${d.kind === "regelwerk" || d.kind === "hausregeln" ? "" : `<br><label class="klein">gehört zu <select data-sys aria-label="Gehört zu Regelwerk">${sysOptionen(d.system)}</select></label>`}</td><td>${d.pages}</td>
    <td class="rechts">${sc ? `<button class="mini" data-act="scan" data-id="${d.id}">${scanDone(d) ? "Weiterlesen" : "Seiten lesen"}</button>` : ""}${bib ? `<button class="mini" data-act="sum" data-id="${d.id}">Überblick</button><button class="mini" data-act="del" data-id="${d.id}" title="Aus der Bibliothek entfernen">Entfernen</button>` : ""}${linked ? `<button class="mini" data-act="unlink" data-id="${d.id}" title="Nur aus dieser Kampagne lösen, das Buch bleibt in der Bibliothek">Lösen</button>` : ""}</td></tr>`;
}
/** Rolle ändern und Scan-Dialog öffnen (für beide Tabellen). */
function bindDocTable(root, rerender) {
  root.addEventListener("change", (e) => {
    const sel = e.target.closest("[data-kind], [data-sys]"); if (!sel) return;
    const d = state.docs.find((x) => x.id === sel.closest("tr").dataset.id); if (!d) return;
    if (sel.matches("[data-sys]")) { d.system = sel.value; save(); return; }
    d.kind = sel.value; save(); rerender?.();
  });
  root.addEventListener("click", (e) => {
    const b = e.target.closest('[data-act="scan"]'); if (b) scanDialog(b.dataset.id, rerender);
  });
}

/** Dialog zum Lesen eines eingescannten Buchs: Probe, alles lesen, pausieren, Kosten vorab. */
function scanDialog(id, rerender) {
  const d = state.docs.find((x) => x.id === id); if (!d?.scan) return;
  const dlg = document.createElement("dialog"); document.body.appendChild(dlg);
  let ctl = null, probe = null, err = "", probeCost = 0;
  // Zwei Wege: die KI (genau, kostet) oder die Texterkennung auf dem Gerät (kostenlos, langsamer, Qualität je nach Scan)
  let engine = usesClaude() && state.settings.apiKey ? "ki" : "lokal", lang = state.settings.ocrSprache || "deu", lokalInfo = "";
  const draw = () => {
    const sc = d.scan, busy = !!ctl;
    if (!sc) { dlg.innerHTML = `<h3>„${esc(d.name)}“ ist fertig gelesen</h3><p>Das Buch ist jetzt durchsuchbar wie jedes andere.</p><div class="zeile rechts"><button type="button" id="sd-zu">Schließen</button></div>`; $("#sd-zu", dlg).onclick = () => dlg.close(); return; }
    const rest = sc.pending.length, done = scanDone(d);
    const ki = engine === "ki";
    dlg.innerHTML = `<h3>„${esc(d.name)}“ ist ein eingescanntes Buch</h3>
      <p>Für <b>${sc.total}</b> Seiten gibt es keinen Text, nur Bilder. Sie müssen erst gelesen werden, danach ist das Buch durchsuchbar. <b>${done}</b> von ${sc.total} sind schon gelesen${sc.failed.length ? `, ${sc.failed.length} fehlgeschlagen` : ""}.</p>
      ${busy ? "" : `<div class="scan-wege">
        <label class="k-weg"><input type="radio" name="sd-weg" value="lokal" ${ki ? "" : "checked"}><b>Auf diesem Gerät</b><small>Kostenlos und ohne Internet, die Seiten verlassen dein Gerät nicht. Langsamer (etwa 5–15 Sekunden je Seite); bei schlechten Scans oder Spalten und Tabellen weniger genau.</small></label>
        <label class="k-weg"><input type="radio" name="sd-weg" value="ki" ${ki ? "checked" : ""} ${usesClaude() ? "" : "disabled"}><b>Mit der KI</b><small>${usesClaude() ? `Genauer, auch bei Spalten und Handschrift. Alle verbleibenden ${rest} Seiten etwa ${Costs.usd(scanEstimate(rest))} (Haiku); die Seiten gehen als Bilder an Anthropic.` : "Nur mit Claude als KI-Anbieter (Einstellungen)."}</small></label>
      </div>
      ${ki ? "" : `<label class="klein">Sprache des Buches <select id="sd-sprache">${Object.entries(OCR_SPRACHEN).map(([k, v]) => `<option value="${k}" ${k === lang ? "selected" : ""}>${v}</option>`).join("")}</select></label>`}`}
      ${busy ? `<progress max="${sc.total}" value="${done}"></progress><p class="klein">${lokalInfo || "Liest …"} ${done} von ${sc.total} Seiten.</p>` : ""}
      ${probe ? `<div class="scan-probe"><b>Probe: so wurde gelesen</b> <span class="klein">${ki ? `– kostete ${Costs.usd(probeCost)}${probe.read ? `, der Rest (${rest} Seiten) etwa ${Costs.usd((probeCost / probe.read) * rest)}` : ""}` : "– kostenlos"}</span>${probe.texts.map((t) => `<p class="klein"><b>Seite ${t.page}:</b> ${esc(t.text.slice(0, 700))}${t.text.length > 700 ? " …" : ""}</p>`).join("") || "<p class='klein'>Auf diesen Seiten wurde kein Text gefunden.</p>"}</div>` : ""}
      ${err ? `<p class="fehler">${esc(err)}</p>` : ""}
      <p class="klein">Das PDF bleibt bis zum Ende auf diesem Gerät.${ki ? " Mit der KI gehen die Seiten als Bilder an Anthropic – nur bei Büchern, die du besitzt." : ""}</p>
      <div class="zeile rechts">
        ${busy ? `<button type="button" id="sd-pause" class="zweit">Pause</button>` : `
          ${sc.failed.length ? `<button type="button" id="sd-retry" class="zweit">Fehlgeschlagene erneut</button>` : ""}
          ${rest >= 4 && !probe ? `<button type="button" id="sd-probe" class="zweit">Probe: 2 Seiten lesen</button>` : ""}
          ${rest ? `<button type="button" id="sd-alle">${probe || done ? "Rest lesen" : "Alle Seiten lesen"}</button>` : ""}
          <button type="button" id="sd-zu" class="zweit">Schließen</button>`}
      </div>`;
    $$("[name=sd-weg]", dlg).forEach((r) => (r.onchange = () => { engine = r.value; probe = null; draw(); }));
    $("#sd-sprache", dlg)?.addEventListener("change", (e) => { lang = e.target.value; state.settings.ocrSprache = lang; save(); });
    $("#sd-zu", dlg)?.addEventListener("click", () => dlg.close());
    $("#sd-pause", dlg)?.addEventListener("click", () => ctl?.abort());
    $("#sd-retry", dlg)?.addEventListener("click", () => { retryFailed(id); draw(); });
    $("#sd-probe", dlg)?.addEventListener("click", () => run(2));
    $("#sd-alle", dlg)?.addEventListener("click", () => run(0));
  };
  const run = async (limit) => {
    if (engine === "ki" && needKey()) return;
    ctl = new AbortController(); err = ""; lokalInfo = engine === "lokal" ? "Die Texterkennung wird gestartet …" : ""; draw();
    try {
      const c0 = state.costs.total;
      const r = await readScan(id, { limit, signal: ctl.signal, engine, lang, onProgress: (p) => { if (engine === "lokal" && p?.status) lokalInfo = p.status === "recognizing text" ? `Liest Seite (${Math.round((p.anteil || 0) * 100)} %) …` : "Lädt die Texterkennung …"; draw(); } });
      if (limit) { probe = r; probeCost = state.costs.total - c0; }
      if (r.failed) err = `${r.failed} Seite(n) konnten nicht gelesen werden (leer oder unlesbar). Du kannst sie erneut versuchen${engine === "lokal" ? " – oder mit der KI lesen lassen" : ""}.`;
    } catch (e) { err = errMsg(e); }
    ctl = null; draw(); rerender?.();
  };
  dlg.addEventListener("close", () => { ctl?.abort(); dlg.remove(); rerender?.(); });
  draw(); dlg.showModal();
}

/** Reiter „Dokumente“ einer Kampagne: Bücher hochladen oder aus der Bibliothek verknüpfen, Suchbereich der KI. */
function tabDokumente(el) {
  el.innerHTML = '<div class="dk-kampagne"></div><div class="dk-hinweis"></div>'; // getrennt, damit das Neuzeichnen des Panels den Hinweis nicht löscht
  docPanel($(".dk-kampagne", el), state.campaign, { kampagne: true });
  const advs = Camp.adventures();
  if (advs.some((x) => x.docIds?.length)) $(".dk-hinweis", el).insertAdjacentHTML("beforeend", `<p class="klein">Zusätzlich in einzelnen Abenteuern: ${advs.filter((x) => x.docIds?.length).map((x) => `${esc(x.titel)} (${x.docIds.filter((id) => state.docs.some((d) => d.id === id)).length})`).join(", ")} – unter „Abenteuer“.</p>`);
}
/** Bücher einer Kampagne oder eines Abenteuers (owner hat docIds): hochladen, verknüpfen, lösen. */
function docPanel(el, c, { kampagne = false } = {}) {
  const render = () => {
    const ids = (c.docIds || []).filter((id) => state.docs.some((d) => d.id === id));
    const linked = ids.map((id) => state.docs.find((d) => d.id === id));
    const free = state.docs.filter((d) => !ids.includes(d.id));
    el.innerHTML = `
      ${kampagne ? `<p class="klein">Hier liegen die Bücher dieser Kampagne – das Grundregelwerk, Erweiterungen, Hausregeln, Abenteuer, Tabellen. Der Assistent und alle KI-Funktionen suchen <b>nur in diesen</b> (und in denen des aktuellen Abenteuers), sobald welche verknüpft sind. Sonst durchsuchen sie die ganze Bibliothek.</p>` : `<p class="klein">Bücher nur für dieses Abenteuer, zum Beispiel das fertige Abenteuerbuch oder Werte-Sheets. Sie gelten zusätzlich zu den Büchern der Kampagne.</p>`}
      ${kampagne ? `<p class="d-bereich">${linked.length && !c.docAll ? `Suchbereich: <b>${linked.length} Buch${linked.length === 1 ? "" : "er"} dieser Kampagne</b>` : `Suchbereich: <b>ganze Bibliothek</b> (${state.docs.length} Buch${state.docs.length === 1 ? "" : "er"})${linked.length ? " – du hast „immer alles durchsuchen“ gewählt" : " – noch nichts verknüpft"}`}</p>` : ""}
      <div class="zeile"><select id="dk-art" aria-label="Rolle">${kindOptions("regelwerk")}</select>
        <label class="datei">Buch hochladen<input type="file" id="dk-datei" multiple accept=".pdf,.txt,.md,.markdown,.html,.htm"></label>
        ${free.length ? `<select id="dk-frei" aria-label="Aus der Bibliothek">${free.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select><button class="zweit" id="dk-verknuepfen">Aus der Bibliothek verknüpfen</button>` : ""}</div>
      <div id="dk-status" class="klein"></div>
      ${linked.length ? `<div class="tabelle-scroll"><table class="tabelle"><tr><th>Titel</th><th>Rolle</th><th>Seiten</th><th></th></tr>${linked.map((d) => docRow(d, { linked: true })).join("")}</table></div>` : `<p class="leer">Noch kein Buch in dieser Kampagne.</p>`}
      ${kampagne ? `<label class="klein"><input type="checkbox" id="dk-alle" ${c.docAll ? "checked" : ""}> Immer die ganze Bibliothek durchsuchen, auch wenn Bücher verknüpft sind</label>` : ""}
      <p class="klein">Abenteuerbücher sind für dich gedacht. Antworten daraus können Geheimnisse enthalten – prüfe sie vor „Zeigen“ oder Handouts auf Spoiler.</p>`;
    $("#dk-datei", el).onchange = async (e) => {
      for (const f of e.target.files) {
        try {
          $("#dk-status", el).textContent = `Lese „${f.name}" …`;
          const r = await importFile(f, $("#dk-art", el).value, (i, n) => ($("#dk-status", el).textContent = `Lese „${f.name}": Seite ${i} von ${n}`));
          (c.docIds ||= []).push(r.id); save();
          toast(r.scan ? `„${f.name}" ist eingescannt: ${r.scan} Seiten ohne Text.` : `„${f.name}" ist jetzt Teil ${kampagne ? "dieser Kampagne" : "dieses Abenteuers"} (${r.pages} Seiten).`);
          if (r.scan) { render(); scanDialog(r.id, render); }
        } catch (err) { toast(`${f.name}: ${errMsg(err)}`, "fehler"); }
      }
      render();
    };
    $("#dk-verknuepfen", el)?.addEventListener("click", () => { (c.docIds ||= []).push($("#dk-frei", el).value); save(); render(); });
    if (kampagne) $("#dk-alle", el).onchange = (e) => { c.docAll = e.target.checked; save(); render(); };
    el.querySelectorAll('[data-act="unlink"]').forEach((b) => (b.onclick = () => { c.docIds = c.docIds.filter((x) => x !== b.dataset.id); save(); render(); }));
  };
  bindDocTable(el, render); // einmal, nicht bei jedem Neuzeichnen (sonst öffnet ein Klick mehrere Dialoge)
  render();
}

// ---------- Reiter: Material ----------
const MAT_SUB = [["mappe", "Mappe"], ["handouts", "Handouts"], ["karten", "Karten"], ["klang", "Klangkulisse"]];
function tabMaterial(el, main) {
  el.innerHTML = `<nav class="k-reiter ab-sub" aria-label="Material">${MAT_SUB.map(([k, t]) => `<button data-matsub="${k}" class="${matSub === k ? "an" : ""}">${t}</button>`).join("")}</nav><div id="mat-host"></div>`;
  $$("[data-matsub]", el).forEach((bt) => (bt.onclick = () => { matSub = bt.dataset.matsub; const hs = { handouts: "#handouts", karten: "#karten", klang: "#klang", mappe: "#start" }[matSub]; if (location.hash !== hs && matSub !== "mappe") go(matSub); else if (matSub === "mappe" && location.hash !== "#start") go("start"); else viewStart(main); }));
  const host = $("#mat-host", el);
  if (matSub === "handouts") return viewHandouts(host);
  if (matSub === "karten") return viewKarten(host);
  if (matSub === "klang") return viewKlang(host);
  tabMaterialMappe(host);
}
function tabMaterialMappe(el) {
  const row = (ico, title, n, href, items) => `
    <article class="eintrag k-material"><header><b>${ico} ${title}</b><span class="stat">${n}</span></header>
      ${items.length ? `<ul>${items.slice(0, 6).map((t) => `<li>${esc(t)}</li>`).join("")}${items.length > 6 ? `<li class="klein">… und ${items.length - 6} weitere</li>` : ""}</ul>` : `<p class="klein">Noch nichts.</p>`}
      <a href="${href}" class="knopf zweit">Öffnen</a></article>`;
  const prepHandouts = Camp.allOracles().flatMap((o) => Object.values(o.prep || {})).flatMap((p) => p.handouts || []);
  el.innerHTML = `<div class="eintraege">
    ${row("", "Handouts", state.handouts.length, "#handouts", state.handouts.map((h) => h.data?.titel || h.data?.kopf || HANDOUT_KINDS[h.kind]?.name || h.kind))}
    ${prepHandouts.length ? row("", "Handouts aus der Ausarbeitung", prepHandouts.length, "#orakel", prepHandouts.map((h) => h.titel || h.kopf || h.art)) : ""}
    ${row("", "Klangszenen", state.scenes.length, "#klang", state.scenes.map((s) => s.name))}
    ${row("", "Kampf", state.combat.list.length, "#kampf", state.combat.list.map((x) => x.name))}
    ${row("", "Chat mit dem Assistenten", state.chat.length, "#assistent", state.chat.filter((m) => m.role === "user").slice(-6).map((m) => m.content.slice(0, 80)))}
  </div>`;
}

// ---------- Reiter: Orakel (Unterort von „Abenteuer“) ----------
function tabOrakel(el, main) {
  el.innerHTML = `<p class="klein"><a href="#start" id="k-zurueck-ab">‹ Zurück zu den Abenteuern</a></p><div id="orakel-host"></div>`;
  $("#k-zurueck-ab", el).onclick = (e) => { e.preventDefault(); campTab = "abenteuer"; go("start"); };
  viewOrakel($("#orakel-host", el), oracleCtx());
}
// ---------- Reiter: Charaktere (Liste, Erschaffen, aus anderer Kampagne übernehmen) ----------
function tabCharaktere(el) { viewCharaktere(el); }

// ---------- Reiter: Notizen ----------
function tabNotizen(el) {
  el.innerHTML = `<p class="klein">Frei für dich: Ideen, Hausregeln, Absprachen mit der Gruppe. Die KI liest die Notizen mit (als SL-Wissen).</p>
    <textarea id="k-notizen" rows="16" placeholder="z. B. Hausregel: Heiltränke als Bonusaktion. Jonas fehlt am 12.3. …">${esc(state.campaign.notes || "")}</textarea>`;
  $("#k-notizen").addEventListener("input", (e) => { state.campaign.notes = e.target.value; save(); });
}

// ======================================================================
// Vorschläge für die Kampagne („In die Kampagne übernehmen?“)
// ======================================================================
const TYPE_ICON = { nsc: "", ort: "", fraktion: "", faden: "", gegenstand: "", notiz: "" };

/** Zeigt eine Vorschlagsleiste. items: [{type,name,text}]. state: "offen" | {n} | "nein" */
function proposalHTML(items, st) {
  if (st === "nein") return `<div class="vorschlag erledigt">✗ Nicht in die Kampagne übernommen.</div>`;
  if (st && typeof st === "object") return `<div class="vorschlag erledigt">✓ ${st.n} ${st.n === 1 ? "Eintrag" : "Einträge"} in „${esc(state.campaign.name)}“ → Welt übernommen.</div>`;
  return `<div class="vorschlag"><div class="v-frage">In die Kampagne „${esc(state.campaign.name)}“ übernehmen?</div>
    <div class="v-chips">${items.map((it, j) => { const ex = Camp.findEntity(it.name); return `
      <label class="v-chip" title="${esc(it.text)}"><input type="checkbox" data-v="${j}" checked> ${esc(it.name)} <small>${ex ? (ex.src === "eigen" ? "ergänzt (eigen)" : "ergänzt") : ENTITY_TYPES[it.type] || "neu"}</small></label>`; }).join("")}</div>
    <div class="zeile"><button class="mini v-ja">Übernehmen</button><button class="mini zweit v-nein">Nein</button></div></div>`;
}
/** Vorschlagsleiste in ein Element setzen und verdrahten. */
function showProposals(el, items, { onDone, st, store, session = 0 } = {}) {
  el.innerHTML = proposalHTML(items, st);
  el.querySelector(".v-ja")?.addEventListener("click", () => {
    const chosen = $$("[data-v]", el).filter((i) => i.checked).map((i) => items[Number(i.dataset.v)]);
    const n = Camp.applyProposals(chosen, session);
    store?.({ n: chosen.length }); save();
    el.innerHTML = proposalHTML(items, { n: chosen.length });
    toast(`${chosen.length} in die Welt übernommen${n.updated ? ` (${n.updated} ergänzt)` : ""}.`);
    onDone?.();
  });
  el.querySelector(".v-nein")?.addEventListener("click", () => { store?.("nein"); save(); el.innerHTML = proposalHTML(items, "nein"); });
}

function editEntity(e, after, prefilledNew = false) {
  const isNew = !e || prefilledNew;
  e = e || { id: uid(), type: "nsc", name: "", text: "", adv: Camp.activeAdv().id };
  dialog(`
    <h3>${isNew ? "Neuer Eintrag" : "Eintrag bearbeiten"}</h3>
    <label>Typ <select id="d-typ">${Object.entries(ENTITY_TYPES).map(([k, v]) => `<option value="${k}" ${k === e.type ? "selected" : ""}>${v}</option>`).join("")}</select></label>
    <label>Name <input id="d-name" value="${esc(e.name)}"></label>
    <label>Beschreibung <textarea id="d-text" rows="8">${esc(e.text)}</textarea></label>
    ${Camp.adventures().length > 1 ? `<label class="klein"><input type="checkbox" id="d-nur" ${e.nur ? "checked" : ""}> Nur in diesem Abenteuer${e.adv && Camp.advById(e.adv) ? ` („${esc(Camp.advById(e.adv).titel)}“)` : ""} – in anderen Abenteuern kennt die KI diesen Eintrag nicht (gut für Geheimnisse und Wegwerf-NSCs)</label>` : ""}`,
    () => {
      const changed = e.text !== $("#d-text").value || e.name !== $("#d-name").value.trim();
      e.type = $("#d-typ").value; e.name = $("#d-name").value.trim() || "Ohne Namen"; e.text = $("#d-text").value;
      if ($("#d-nur")) { e.nur = $("#d-nur").checked; if (e.nur && !(e.adv && Camp.advById(e.adv))) e.adv = Camp.activeAdv().id; }
      if (isNew && !prefilledNew) e.src = "eigen"; else if (!isNew && changed) e.src = "eigen"; // selbst bearbeitet = eigenes
      if (isNew) state.campaign.entities.push(e);
      save(); after?.();
    });
}

function dialog(html, onOk, okText = "Speichern") {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog">${html}<div class="zeile rechts"><button value="abbrechen" class="zweit">Abbrechen</button><button value="ok">${okText}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener("close", () => { if (d.returnValue === "ok") onOk?.(d); d.remove(); });
  d.showModal();
  return d;
}

// ======================================================================
// Ansicht: SL-Assistent
// ======================================================================
const GENERATORS = [
  { k: "nsc", label: "NSC", prompt: "Erzeuge einen spontan einsetzbaren NSC passend zur Kampagne und aktuellen Lage: Name, Rolle, Aussehen (1 Satz), Persönlichkeit, Sprechweise/Marotte, Wunsch, Geheimnis, was er/sie über aktuelle Ereignisse weiß, ein Zitat zum Vorlesen. Wenn Regeln geladen sind, ergänze kompakte Spielwerte nach dem Regelwerk.", type: "nsc" },
  { k: "taverne", label: "Taverne/Laden", prompt: "Erzeuge eine Taverne oder einen Laden: Name, Atmosphäre zum Vorlesen (3 Sätze), Besitzer:in mit Marotte, 3 Gäste mit Haken, Speisekarte oder Waren mit Preisen im Stil des Regelwerks, ein Gerücht.", type: "ort" },
  { k: "ort", label: "Ort", prompt: "Beschreibe einen Ort, den die Gruppe gerade betritt: Vorlesetext (Sinne: Sehen, Hören, Riechen), 3 interessante Details zum Untersuchen, eine versteckte Sache, eine mögliche Gefahr.", type: "ort" },
  { k: "gegner", label: "Gegner", prompt: "Erstelle eine Begegnung mit Gegnern, die zur Gruppe passt: Gegnertypen mit vollständigen Spielwerten nach dem geladenen Regelwerk (mit Quellenangabe, wenn aus dem Buch), Taktik, Moral (wann fliehen sie), Beute. Fehlen Regeln, nutze ein generisches System und sag das.", type: "notiz" },
  { k: "beute", label: "Beute", prompt: "Würfle eine passende Beute für die aktuelle Szene aus: Münzen, 3 gewöhnliche Gegenstände, 1 besonderer Gegenstand mit kurzer Geschichte. Preise und Werte nach Regelwerk, wenn vorhanden.", type: "gegenstand" },
  { k: "namen", label: "10 Namen", prompt: "Gib 10 passende Namen für die Spielwelt: 4 Personen (mit Halbsatz Beschreibung), 3 Orte, 3 Gasthäuser oder Schiffe. Nur eine Liste.", type: "notiz" },
  { k: "geruecht", label: "Gerüchte", prompt: "Erzeuge 6 Gerüchte, die in der aktuellen Gegend kursieren. Markiere jeweils (wahr / halb wahr / falsch) und wie sie mit offenen Fäden verbunden sind.", type: "faden" },
  { k: "twist", label: "Wendung", prompt: "Schlage 3 mögliche Wendungen für die aktuelle Situation vor, die auf bisherigen Ereignissen und offenen Fäden aufbauen. Jeweils mit Auslöser und Folgen.", type: "faden" },
  { k: "wetter", label: "Wetter & Reise", prompt: "Bestimme Wetter für die nächsten 3 Tage und eine Reisebegegnung (nicht zwingend Kampf) passend zur Region.", type: "notiz" },
];

const GEN_GRUPPEN = [["Personen & Orte", ["nsc", "taverne", "ort", "namen"]], ["Im Spiel", ["gegner", "beute", "geruecht", "twist", "wetter"]]];
const BEISPIELE = ["Welche Schwierigkeit hat Spurenlesen im Regen?", "Die Spieler wollen den Dieb verfolgen – gib mir eine Verfolgungsjagd-Regel", "Fasse zusammen, was die Gruppe bisher über den Gegenspieler weiß"];
const kiKontext = () => {
  const adv = Camp.currentAdv?.() || Camp.activeAdv(), docs = scopeDocs().length, welt = state.campaign.entities.length;
  return `Die KI kennt: ${Camp.adventures().length > 1 ? `Abenteuer „${adv.titel}“, ` : ""}${welt} Welt-Einträge, Sitzungslog und Zusammenfassungen${docs ? `, ${docs} Buch${docs === 1 ? "" : "bücher"}` : ", noch keine Bücher"}.`;
};

let kiTab = "fragen";
/** Zu welchem Reiter gehört eine Nachricht? Ältere Einträge ohne Marke: Generator-Antworten samt ihrer Frage → „gen“. */
const chatMode = (i) => {
  const m = state.chat[i];
  if (m.mode) return m.mode;
  const n = m.role === "user" ? state.chat[i + 1] : m;
  return n?.role === "assistant" && n.genType ? "gen" : "fragen";
};

function viewAssistent(main) {
  const gen = (k) => GENERATORS.find((g) => g.k === k);
  const seit = Date.now(); // beim Öffnen der Seite ist alles leer – gezeigt wird nur, was in diesem Besuch gesucht wurde
  main.innerHTML = `
    <section class="karte ki-seite">
      <header class="ki-kopf">
        <div><h2>KI fragen</h2><p class="klein" id="a-kontext">${esc(kiKontext())}</p></div>
        <button class="zweit" id="a-leer"></button>
      </header>
      <nav class="k-reiter ki-reiter" aria-label="KI-Bereiche">
        <button data-ki="fragen">Fragen &amp; Suchen</button>
        <button data-ki="gen">Generieren</button>
      </nav>
      <div id="ki-inhalt" class="ki-inhalt"></div>
      <div class="ki-wissen klein"><span>Einbeziehen:</span>
        <label><input type="checkbox" id="a-mem" checked> Welt der Kampagne</label>
        <label class="ki-weg" id="a-weg-label">Antwort: <select id="a-weg" aria-label="Reihenfolge Bibliothek und KI">
          <option value="beide">erst Bibliothek, dann KI</option>
          <option value="buch">nur Bibliothek (ohne KI)</option>
          <option value="ki">nur KI</option>
        </select></label>
      </div>
    </section>`;
  const inhalt = $("#ki-inhalt");
  let verlauf;

  const renderAll = () => {
    const idx = state.chat.map((_, i) => i).filter((i) => chatMode(i) === kiTab && (state.chat[i].ts || 0) >= seit);
    verlauf.innerHTML = idx.length
      ? idx.map((i) => bubble(state.chat[i], i)).join("")
      : "";
    verlauf.scrollTop = verlauf.scrollHeight;
    $$(".v-platz", verlauf).forEach((el) => {
      const m = state.chat[Number(el.dataset.i)];
      showProposals(el, m.proposals, { st: m.pstate === "offen" ? null : m.pstate, store: (v) => (m.pstate = v) });
    });
  };

  const fundOf = (hits) => hits.map((h) => ({ docName: h.docName, page: h.page, text: h.text }));
  /** Frage stellen: erst die Bibliothek durchsuchen (zeigt die Fundstellen sofort), dann – je nach Wahl – die KI mit genau diesen Stellen. */
  const send = async (text, { mode = "fragen", label = "", genType, wegWahl = "ki", fund = null, ohneFrage = false } = {}) => {
    if (!text.trim()) return;
    if (wegWahl !== "buch" && needKey()) return;
    if (!ohneFrage) state.chat.push({ role: "user", content: text, mode, ts: Date.now(), ...(label ? { label } : {}) });
    const sichtbar = (_, i) => chatMode(i) === mode && (state.chat[i].ts || 0) >= seit;
    const same0 = state.chat.filter(sichtbar);
    const hatBuecher = scopeDocs().length > 0;
    let hits = fund;
    if (!hits && wegWahl !== "ki" && hatBuecher) {
      renderAll();
      const t = document.createElement("div"); t.className = "bubble ki"; t.innerHTML = '<p class="denkt">Durchsucht die Bibliothek …</p>'; verlauf.appendChild(t);
      hits = fundOf(await scopedSearch(text + " " + (mode === "fragen" ? same0.slice(-3, -1).map((m) => m.content).join(" ") : ""), { k: 8 }));
    }
    const keinFund = !!hatBuecher && wegWahl !== "ki" && !(hits && hits.length);
    if (wegWahl === "buch") {
      state.chat.push({ role: "assistant", content: "", mode, ts: Date.now(), nurBuch: true, fund: hits || [], keinFund: keinFund || !hatBuecher, ...(hatBuecher ? {} : { keineBuecher: true }) });
      save(); renderAll(); return;
    }
    renderAll();
    const box = document.createElement("div");
    box.className = "bubble ki";
    box.innerHTML = fundHTML({ fund: hits || [], keinFund }) + '<div class="md"></div>';
    verlauf.appendChild(box);
    verlauf.scrollTop = verlauf.scrollHeight;
    const same = state.chat.filter((m, i) => sichtbar(m, i) && !m.nurBuch);
    const { system } = await buildSystem({ query: text, useLib: wegWahl !== "ki", useMem: $("#a-mem").checked, extra: PROPOSE, hits: wegWahl === "ki" ? [] : hits, keinFund });
    try {
      // Fragen bauen aufeinander auf; Generatoren sind einzelne Aufträge ohne den bisherigen Verlauf
      const msgs = (mode === "fragen" ? same.slice(-16) : same.slice(-1)).map((m) => ({ role: m.role, content: m.content }));
      const raw = await streamInto(box.querySelector(".md"), { system, messages: msgs });
      const { clean, items } = Camp.parseProposals(raw);
      state.chat.push({ role: "assistant", content: clean, mode, ts: Date.now(), fund: hits || [], keinFund, genType, ...(items.length ? { proposals: items, pstate: "offen" } : {}) });
      save();
      renderAll();
    } catch {
      if (!ohneFrage) state.chat.pop();
      renderAll();
    }
  };

  const showTab = () => {
    $$(".ki-reiter button", main).forEach((b) => b.classList.toggle("an", b.dataset.ki === kiTab));
    $("#a-leer").textContent = kiTab === "fragen" ? "Neues Gespräch" : "Ergebnisse leeren";
    $("#a-weg-label").hidden = kiTab !== "fragen";
    $("#a-weg").value = state.settings.kiWeg || "beide";
    $("#a-weg").onchange = () => { state.settings.kiWeg = $("#a-weg").value; save(); };
    $("#a-leer").title = "Löscht nur diese Liste hier, nichts in der Kampagne";
    if (kiTab === "fragen") {
      inhalt.innerHTML = `<div id="a-verlauf" class="verlauf"></div>
        <div class="eingabe">
          <textarea id="a-text" rows="2" placeholder="Frag etwas oder beschreibe die Lage …" title="Strg+Enter sendet"></textarea>
          <button id="a-senden">Senden</button>
        </div>`;
      verlauf = $("#a-verlauf");
      renderAll();
      $("#a-senden").onclick = () => { const t = $("#a-text").value; $("#a-text").value = ""; send(t, { wegWahl: $("#a-weg").value }); };
      $("#a-text").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("#a-senden").click(); });
      verlauf.addEventListener("click", (e) => { const b = e.target.closest(".bsp"); if (b) { $("#a-text").value = b.textContent; $("#a-text").focus(); } });
    } else {
      inhalt.innerHTML = `<div class="ki-gen">
          ${GEN_GRUPPEN.map(([t, ks]) => `<div class="ki-gruppe"><h3>${esc(t)}</h3><div class="knoepfe">${ks.map((k) => `<button class="gen" data-k="${k}">${gen(k).label}</button>`).join("")}</div></div>`).join("")}
          <label class="ki-wunsch">Besonderer Wunsch (optional)<input id="a-wunsch" placeholder="z. B. „in einem Hafendorf“, „für Stufe 3“, „düster“"></label>
        </div>
        <div id="a-verlauf" class="verlauf"></div>`;
      verlauf = $("#a-verlauf");
      renderAll();
      $$(".gen", inhalt).forEach((b) => (b.onclick = () => {
        const g = gen(b.dataset.k), w = $("#a-wunsch").value.trim();
        send(g.prompt + (w ? `\nBesonderer Wunsch: ${w}` : ""), { mode: "gen", label: g.label + (w ? ` – ${w}` : ""), genType: g.type, wegWahl: "beide" });
      }));
    }
    verlauf.addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-act]"); if (!b) return;
      const m = state.chat[Number(b.dataset.i)];
      if (b.dataset.act === "kifrage") {
        const q = state.chat[Number(b.dataset.i) - 1];
        if (q?.role === "user") send(q.content, { mode: "fragen", wegWahl: "beide", fund: m.fund || [], ohneFrage: true });
      }
      if (b.dataset.act === "mem") {
        const name = (m.content.match(/\*\*([^*]{2,60})\*\*/) || m.content.match(/^#+\s*(.+)$/m) || [, "Notiz"])[1];
        editEntity({ id: uid(), type: m.genType || "notiz", name, text: m.content }, null, true);
      }
      if (b.dataset.act === "log") { state.log.push({ id: uid(), session: currentSession(), text: m.content.slice(0, 2000), ts: Date.now() }); save(); toast("Ins Sitzungslog übernommen."); }
      if (b.dataset.act === "copy") { navigator.clipboard.writeText(m.content); toast("Kopiert."); }
      if (b.dataset.act === "kampf") chatToCombat(m.content, b);
      if (b.dataset.act === "live") { const nr = addLiveText(m.content); toast(`Liegt in ${Camp.sessionLabel(nr)} im Live-Modus bereit.`); }
      if (b.dataset.act === "zeigen") shareScene({ kind: "text", text: m.content }, "Text");
    });
  };
  $$(".ki-reiter button", main).forEach((b) => (b.onclick = () => { kiTab = b.dataset.ki; showTab(); }));
  $("#a-leer").onclick = () => {
    if (!confirm(kiTab === "fragen" ? "Gespräch leeren?" : "Ergebnisse leeren?")) return;
    state.chat = state.chat.filter((_, i) => chatMode(i) !== kiTab); save(); renderAll();
  };
  showTab();
}

/** Fundstellen aus der Bibliothek – steht vor der KI-Antwort. */
function fundHTML(m, offen = false) {
  if (m.fund?.length) {
    return `<details class="fund" ${offen ? "open" : ""}><summary>Fundstellen in der Bibliothek (${m.fund.length})</summary>${m.fund.map((h) => `<article class="treffer"><header><b>${esc(h.docName)}</b> · Seite ${h.page}</header><p>${esc(h.text)}</p></article>`).join("")}</details>`;
  }
  return m.keinFund ? `<p class="quellen">Keine passende Stelle in den Büchern gefunden.</p>` : "";
}

function bubble(m, i) {
  if (m.role === "user") return `<div class="bubble du">${esc(m.label || m.content)}</div>`;
  if (m.nurBuch) {
    return `<div class="bubble ki">${m.keineBuecher ? `<p class="quellen">Es sind noch keine Bücher geladen oder mit der Kampagne verknüpft (Reiter „Dokumente“ bzw. „Nachschlagen“).</p>` : fundHTML(m, true)}
      <div class="aktionen"><button class="mini" data-act="kifrage" data-i="${i}">Jetzt die KI dazu fragen</button></div></div>`;
  }
  return `<div class="bubble ki">${fundHTML(m)}<div class="md">${md(m.content)}</div>
    ${!m.fund && m.sources?.length ? `<div class="quellen">Durchsucht: ${esc([...new Set(m.sources)].slice(0, 6).join(" · "))}</div>` : ""}
    ${m.proposals?.length ? `<div class="v-platz" data-i="${i}"></div>` : ""}
    <div class="aktionen"><button class="mini" data-act="mem" data-i="${i}" title="Die Antwort als Eintrag in die Welt der Kampagne speichern">In die Welt speichern</button><button class="mini" data-act="copy" data-i="${i}">⧉ Kopieren</button><details class="mehr"><summary class="mini">Mehr ▾</summary><div class="mehr-menue"><button class="mini" data-act="log" data-i="${i}">Ins Sitzungslog</button><button class="mini" data-act="kampf" data-i="${i}">Gegner in den Kampf</button><button class="mini" data-act="live" data-i="${i}" title="Liegt in der nächsten Sitzung im Live-Modus zum Vorlesen bereit">Als Vorlesetext in den Live-Modus</button><button class="mini" data-act="zeigen" data-i="${i}" title="Vorher prüfen, ob nichts Geheimes drinsteht">Den Spielern zeigen</button></div></details></div></div>`;
}

// ======================================================================
// Ansicht: Bibliothek
// ======================================================================
// ---------- Freie Quellen: holen, verlinken, von Adresse laden (Bibliothek und Recherche) ----------
const SYS_ID = { coc7: "coc", dsa5: "dsa" }; // eingebaute Kampagnen-Systeme → Schlüssel der Recherche-Liste
function freieQuellenKarte(sys = "alle", { waehlbar = true } = {}) {
  if (sys !== "alle" && !SYSTEMS[sys]) sys = SYS_ID[sys] || "alle";
  const passt = (e) => sys === "alle" || e.system === sys;
  const hat = (e) => state.docs.some((d) => d.name === e.name);
  const tag = (k) => (sys === "alle" && SYSTEMS[k] ? `<span class="frei-tag">${esc(SYSTEMS[k].name)}</span> ` : "");
  const holen = (e) => `<div class="frei-zeile"><div>${tag(e.system)}<b>${esc(e.name)}</b><br><small class="klein">${esc(e.info)} · ${esc(e.lizenz)}</small></div><button class="mini" data-holen="${e.id}" ${hat(e) ? "disabled" : ""}>${hat(e) ? "✓ in der Bibliothek" : "In die Bibliothek holen"}</button></div>`;
  const link = (name, url, info, k) => `<div class="frei-zeile"><div>${tag(k)}<b>${esc(name)}</b>${info ? `<br><small class="klein">${esc(info)}</small>` : ""}</div><a class="knopf zweit" href="${esc(url)}" target="_blank" rel="noopener">Öffnen ↗</a></div>`;
  const systeme = Object.entries(SYSTEMS).filter(([k]) => k !== "alle" && (sys === "alle" || k === sys));
  const regel = HOLEN.filter((e) => e.gruppe === "regel" && passt(e)).map(holen);
  const mehr = HOLEN.filter((e) => e.gruppe === "mehr" && passt(e)).map(holen);
  const such = (k, v) => `https://www.google.com/search?q=${encodeURIComponent(`${v.q} kostenlos Abenteuer PDF site:drivethrurpg.com`)}`;
  const abenteuer = [
    ...ABENTEUER.filter((e) => (e.system === "alle" ? sys === "alle" : passt(e))).map((e) => link(e.name, e.url, e.info, e.system)),
    ...systeme.map(([k, v]) => link(`Gratis-Abenteuer für ${v.name} suchen`, such(k, v), "Kostenlose Abenteuer bei DriveThruRPG (Filter „kostenlos“).", k)),
    ...systeme.map(([k, v]) => link(`Freie Ein-Abend-Abenteuer für ${v.name} (itch.io)`, `https://itch.io/search?q=${encodeURIComponent(v.q + " adventure free")}`, "Viele Autoren, die Lizenz steht auf jeder Seite.", k)),
  ];
  return `<section class="karte freie">
    <h2>Freie Regelwerke & Abenteuer</h2>
    <p class="klein">Kostenlose Quellen. Was sich direkt laden lässt, kommt mit einem Klick in deine Bibliothek – danach zitiert der Assistent daraus mit Fundstelle. Bei allen anderen: dort herunterladen und unter „Dateien wählen“ ablegen.</p>
    ${waehlbar ? `<label>System <select class="frei-sys">${Object.entries(SYSTEMS).map(([k, v]) => `<option value="${k}" ${k === sys ? "selected" : ""}>${k === "alle" ? "Alle Systeme" : esc(v.name)}</option>`).join("")}</select></label>` : ""}
    <h3>Regelwerke</h3>${regel.join("") || '<p class="klein">Für dieses System gibt es kein frei lizenziertes Regelbuch zum Holen. Hast du das Buch als PDF, lege es oben unter „Dateien wählen“ ab.</p>'}
    <h3>Abenteuer & Gamebooks</h3>${abenteuer.join("")}
    ${mehr.length ? `<h3>Monsterbücher & Erweiterungen</h3>${mehr.join("")}` : ""}
    <h3>Von Internetadresse laden</h3>
    <div class="zeile"><input class="frei-url" placeholder="https://… (PDF, Textdatei oder Webseite)"><select class="frei-art" aria-label="Rolle">${kindOptions("gamebook")}</select><button class="frei-lade">Laden</button></div>
    <div class="frei-status klein" role="status"></div>
  </section>`;
}

function freieQuellenBinden(root, fertig, neuZeichnen) {
  const sw = $(".frei-sys", root); if (sw) sw.onchange = () => neuZeichnen?.(sw.value);
  const st = $(".frei-status", root), say = (t, fehler) => { st.textContent = t; st.classList.toggle("fehler", !!fehler); };
  root.querySelectorAll("[data-holen]").forEach((b) => (b.onclick = async () => {
    const e = HOLEN.find((x) => x.id === b.dataset.holen);
    root.querySelectorAll("[data-holen]").forEach((x) => (x.disabled = true));
    try {
      say(`Hole „${e.name}“ …`);
      const r = await holeOpen5e(e, (t) => say(`Hole „${e.name}“ – ${t}`));
      say(""); toast(`„${e.name}“ geladen (${r.chunks} Abschnitte).`);
      fertig?.();
    } catch (err) { say(errMsg(err), true); root.querySelectorAll("[data-holen]").forEach((x) => (x.disabled = false)); }
  }));
  $(".frei-lade", root).onclick = async () => {
    const url = $(".frei-url", root).value.trim();
    if (!url) return say("Bitte eine Internetadresse eingeben.", true);
    try {
      say("Lade …");
      const r = await ladeAdresse(url, $(".frei-art", root).value, "", (i, n) => say(`Lese Seite ${i} von ${n}`));
      say(""); toast(`Geladen: ${r.pages} Seiten, ${r.chunks} Abschnitte.`);
      $(".frei-url", root).value = "";
      fertig?.();
    } catch (err) { say(errMsg(err), true); }
  };
}

function viewBibliothek(main) {
  main.innerHTML = `
    <section class="karte">
      <h2>Regelwerke & Gamebooks laden</h2>
      <p class="klein">PDF, TXT, Markdown oder HTML. <b>Eingescannte PDFs</b> erkennt die App und kann sie per KI lesen. Die Dateien bleiben in deinem Browser. Bei Fragen schickt die App nur die passenden Abschnitte an die KI.</p>
      <div class="zeile">
        <select id="b-art">${kindOptions("regelwerk")}</select>
        <label class="datei">Dateien wählen<input type="file" id="b-datei" multiple accept=".pdf,.txt,.md,.markdown,.html,.htm"></label>
      </div>
      <div id="b-status" class="klein"></div>
      <div id="b-liste"></div>
    </section>
    <div id="b-frei"></div>
    <section class="karte">
      <h2>In den Büchern suchen</h2>
      <p class="klein">Schnelle Stichwortsuche. Für eine Antwort der KI mit Quellen: <button class="mini zweit" id="b-ki-auf" type="button">Fragen &amp; Suchen öffnen</button></p>
      <div class="zeile"><input id="b-suche" placeholder="Stichworte, z. B. Klettern Probe Schwierigkeit"><button id="b-los">Suchen</button><button id="b-frag" class="zweit">Frag das Buch</button></div>
      <div id="b-antwort" class="md"></div>
      <div id="b-treffer"></div>
    </section>`;
  const renderDocs = () => {
    $("#b-liste").innerHTML = state.docs.length
      ? `<table class="tabelle"><tr><th>Titel</th><th>Rolle</th><th>Seiten</th><th></th></tr>${state.docs.map((d) => docRow(d, { bib: true })).join("")}</table>`
      : '<p class="leer">Noch keine Bücher geladen.</p>';
  };
  renderDocs();
  const freiZeigen = (sys = SYS_ID[state.campaign.system] || (SYSTEMS[state.campaign.system] ? state.campaign.system : "alle")) => { $("#b-frei").innerHTML = freieQuellenKarte(sys); freieQuellenBinden($("#b-frei"), () => viewBibliothek(main), freiZeigen); };
  freiZeigen();
  $("#b-datei").onchange = async (e) => {
    for (const f of e.target.files) {
      try {
        $("#b-status").textContent = `Lese „${f.name}" …`;
        const r = await importFile(f, $("#b-art").value, (i, n) => ($("#b-status").textContent = `Lese „${f.name}": Seite ${i} von ${n}`));
        toast((r.scan ? `„${f.name}" ist eingescannt: ${r.scan} Seiten ohne Text.` : `„${f.name}" geladen: ${r.pages} Seiten, ${r.chunks} Abschnitte.`) + (r.system && $("#b-art").value !== "regelwerk" ? ` Gehört zu: ${sysName(r.system)} (in der Liste änderbar).` : ""));
        if (r.scan) { renderDocs(); scanDialog(r.id, renderDocs); }
      } catch (err) { toast(`${f.name}: ${errMsg(err)}`, "fehler"); }
    }
    $("#b-status").textContent = ""; e.target.value = ""; renderDocs();
  };
  bindDocTable($("#b-liste"), renderDocs);
  $("#b-liste").addEventListener("click", async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    const d = state.docs.find((x) => x.id === b.dataset.id);
    if (b.dataset.act === "del" && confirm(`„${d.name}" entfernen?`)) { await removeDoc(d.id); renderDocs(); }
    if (b.dataset.act === "sum") {
      if (needKey()) return;
      const parts = await docText(d.id);
      // Überblick aus gleichmäßig verteilten Stichproben (spart Kosten bei großen Büchern)
      const step = Math.max(1, Math.floor(parts.length / 60));
      const sample = parts.filter((_, i) => i % step === 0).slice(0, 60).map((c) => `[S. ${c.page}] ${c.text.slice(0, 600)}`).join("\n\n");
      $("#b-antwort").scrollIntoView({ behavior: "smooth" });
      streamInto($("#b-antwort"), {
        system: systemPrompt(),
        messages: [{ role: "user", content: `Hier sind Stichproben aus dem Buch „${d.name}" (${d.kind}). Erstelle einen Überblick für die Spielleitung: Worum geht es, Aufbau/Kapitel mit Seitenzahlen soweit erkennbar, Kernmechaniken (bei Regelwerken) bzw. Handlung, wichtige NSCs, Orte und Twists (bei Abenteuern, als SPOILER markiert), und was man vor der ersten Sitzung lesen sollte.\n\n${sample}` }],
      }).catch(() => {});
    }
  });
  const doSearch = async () => {
    const q = $("#b-suche").value;
    const hits = await search(q, { k: 12 });
    $("#b-treffer").innerHTML = hits.length
      ? hits.map((h) => `<article class="treffer"><header><b>${esc(h.docName)}</b> · Seite ${h.page}</header><p>${highlight(esc(h.text), q)}</p></article>`).join("")
      : '<p class="leer">Keine Treffer.</p>';
    return hits;
  };
  $("#b-ki-auf")?.addEventListener("click", () => schubladeAuf());
  $("#b-los").onclick = doSearch;
  $("#b-suche").addEventListener("keydown", (e) => e.key === "Enter" && doSearch());
  $("#b-frag").onclick = async () => {
    if (needKey()) return;
    const q = $("#b-suche").value; if (!q.trim()) return;
    await doSearch();
    const { system } = await buildSystem({ query: q, useMem: false });
    streamInto($("#b-antwort"), { system, messages: [{ role: "user", content: `Beantworte anhand der Auszüge: ${q}\nNenne Seitenzahlen. Wenn die Auszüge nicht reichen, sag das.` }] }).catch(() => {});
  };
}
function highlight(text, q) {
  const words = q.split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 8));
  if (!words.length) return text;
  return text.replace(new RegExp(`(${words.join("|")})`, "gi"), "<mark>$1</mark>");
}

// ======================================================================
// Ansicht: Karten
// ======================================================================
let mapState = { type: "welt", style: "pergament", seed: String(Math.floor(Math.random() * 99999)), sea: 0.5, mountains: 0.5, forest: 0.5, moisture: 0.5, coast: "keine", river: true, names: {}, title: "", desc: "", legend: [], keywords: "" };

function viewKarten(main) {
  main.innerHTML = `
    <div class="karten-layout">
      <section class="karte steuer">
        <label>Kartenart <select id="m-typ">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
        <label>Stil <select id="m-stil">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
        <label>Beschreibung (für KI-Beschriftung)
          <textarea id="m-desc" rows="4" placeholder="z. B. Raue Küstenregion im Norden, Sumpf im Süden, ein Bergzug teilt das Land, Hauptstadt am Fluss">${esc(mapState.desc)}</textarea></label>
        <button id="m-ki">Mit KI gestalten & beschriften</button>
        <details><summary>Feineinstellungen</summary>
          <label>Titel <input id="m-title" value="${esc(mapState.title)}"></label>
          <label>Meeresspiegel <input type="range" id="m-sea" min="0" max="1" step="0.05" value="${mapState.sea}"></label>
          <label>Gebirge <input type="range" id="m-mountains" min="0" max="1" step="0.05" value="${mapState.mountains}"></label>
          <label>Wald <input type="range" id="m-forest" min="0" max="1" step="0.05" value="${mapState.forest}"></label>
          <label>Feuchtigkeit <input type="range" id="m-moisture" min="0" max="1" step="0.05" value="${mapState.moisture}"></label>
          <label>Küste <select id="m-coast">${["keine", "nord", "süd", "ost", "west"].map((c) => `<option ${c === mapState.coast ? "selected" : ""}>${c}</option>`).join("")}</select></label>
          <label><input type="checkbox" id="m-river" ${mapState.river ? "checked" : ""}> Flüsse</label>
          <label>Startwert (Seed) <input id="m-seed" value="${esc(mapState.seed)}"></label>
        </details>
        <div class="zeile"><button id="m-neu" class="zweit">Neu würfeln</button><button id="m-png" class="zweit">⬇ PNG</button></div>
        <button id="m-mem" class="zweit">Orte ins Gedächtnis</button>
        <fieldset class="nebel">
          <legend>Nebel des Krieges</legend>
          <label><input type="checkbox" id="n-an" ${mapState.fog ? "checked" : ""}> Nebel an</label>
          <div id="n-werkzeug" ${mapState.fog ? "" : "hidden"}>
            <div class="zeile kompakt">
              <label><input type="radio" name="n-modus" value="0" checked> Aufdecken</label>
              <label><input type="radio" name="n-modus" value="1"> Verdecken</label>
            </div>
            <label>Pinsel <input type="range" id="n-groesse" min="1" max="14" step="1" value="${mapState.fogBrush || 5}"></label>
            <div class="zeile"><button id="n-alles-weg" class="zweit mini">Alles aufdecken</button><button id="n-alles-zu" class="zweit mini">Alles verdecken</button></div>
            <p class="klein">Mit Maus oder Finger auf der Karte malen. Du siehst die Karte durch einen Schleier, die Spieler nur das Aufgedeckte.</p>
          </div>
        </fieldset>
        <button id="m-zeigen">Den Spielern zeigen</button>
      </section>
      <section class="karte leinwand">
        <div class="karten-stapel"><canvas id="m-canvas"></canvas><canvas id="m-nebel" class="nebel-ebene"></canvas></div>
        <div id="m-legende" class="md"></div>
      </section>
    </div>`;
  $("#m-typ").value = mapState.type; $("#m-stil").value = mapState.style;
  const canvas = $("#m-canvas");
  const draw = () => {
    mapState.labels = generate(canvas, { ...mapState, keywords: mapState.keywords || mapState.desc });
    $("#m-legende").innerHTML = mapState.legend?.length ? md("### Legende\n" + mapState.legend.map((l) => `- **${l.name}**: ${l.text}`).join("\n")) : "";
  };
  const read = () => {
    mapState.type = $("#m-typ").value; mapState.style = $("#m-stil").value; mapState.title = $("#m-title").value;
    for (const k of ["sea", "mountains", "forest", "moisture"]) mapState[k] = Number($("#m-" + k).value);
    mapState.coast = $("#m-coast").value; mapState.river = $("#m-river").checked; mapState.seed = $("#m-seed").value; mapState.desc = $("#m-desc").value;
  };
  $$("select, input", $(".steuer")).forEach((el) => el.addEventListener("change", () => { read(); draw(); }));
  $("#m-desc").addEventListener("change", () => { mapState.desc = $("#m-desc").value; mapState.keywords = mapState.desc; });
  $("#m-neu").onclick = () => { $("#m-seed").value = String(Math.floor(Math.random() * 99999)); read(); draw(); };
  $("#m-png").onclick = () => canvas.toBlob((b) => download(`${(mapState.title || "karte").replace(/\W+/g, "_")}.png`, b));
  // ---------- Nebel des Krieges ----------
  const fogCanvas = $("#m-nebel");
  const mapKey = () => `${mapState.type}|${mapState.style}|${mapState.seed}|${mapState.title}`;
  const drawFogLayer = () => {
    fogCanvas.width = canvas.width; fogCanvas.height = canvas.height;
    const fctx = fogCanvas.getContext("2d"); fctx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
    if (mapState.fog) drawFog(fctx, mapState.fog, fogCanvas.width, fogCanvas.height, "sl");
    fogCanvas.classList.toggle("aktiv", !!mapState.fog);
  };
  let fogSendTimer = null;
  const sendFog = (now = false) => {
    clearTimeout(fogSendTimer);
    const go = () => Share.updateFog(mapKey(), mapState.fog ? encodeFog(mapState.fog) : null);
    now ? go() : (fogSendTimer = setTimeout(go, 120));
  };
  $("#n-an").onchange = (e) => {
    mapState.fog = e.target.checked ? createFog(canvas.width, canvas.height, true) : null;
    $("#n-werkzeug").hidden = !e.target.checked; drawFogLayer(); sendFog(true);
  };
  $("#n-groesse").oninput = (e) => (mapState.fogBrush = Number(e.target.value));
  $("#n-alles-weg").onclick = () => { if (mapState.fog) { mapState.fog.cells.fill(0); drawFogLayer(); sendFog(true); } };
  $("#n-alles-zu").onclick = () => { if (mapState.fog) { mapState.fog.cells.fill(1); drawFogLayer(); sendFog(true); } };
  let painting = false, raf = 0;
  const paintAt = (ev) => {
    if (!mapState.fog) return;
    const r = fogCanvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * (fogCanvas.width / r.width), y = (ev.clientY - r.top) * (fogCanvas.height / r.height);
    const value = Number($('input[name="n-modus"]:checked').value);
    if (paint(mapState.fog, x, y, mapState.fogBrush || 5, value)) {
      cancelAnimationFrame(raf); raf = requestAnimationFrame(drawFogLayer); sendFog();
    }
  };
  fogCanvas.addEventListener("pointerdown", (ev) => { if (!mapState.fog) return; painting = true; fogCanvas.setPointerCapture(ev.pointerId); paintAt(ev); ev.preventDefault(); });
  fogCanvas.addEventListener("pointermove", (ev) => painting && paintAt(ev));
  const endPaint = () => { if (painting) { painting = false; sendFog(true); } };
  fogCanvas.addEventListener("pointerup", endPaint); fogCanvas.addEventListener("pointercancel", endPaint);
  $("#m-zeigen").onclick = () => shareScene({ kind: "karte", key: mapKey(), title: mapState.title || "", src: canvas.toDataURL("image/jpeg", 0.85), fog: mapState.fog ? encodeFog(mapState.fog) : null }, "Karte");

  $("#m-mem").onclick = () => {
    if (!mapState.legend?.length) return toast("Erst mit KI beschriften, dann gibt es Ortsbeschreibungen.", "warn");
    for (const l of mapState.legend) state.campaign.entities.push({ id: uid(), type: "ort", name: l.name, text: l.text + (mapState.title ? ` (Karte: ${mapState.title})` : "") });
    save(); toast(`${mapState.legend.length} Orte übernommen.`);
  };
  $("#m-ki").onclick = async () => {
    if (needKey()) return;
    read();
    const btn = $("#m-ki"); btn.disabled = true; btn.textContent = "KI arbeitet …";
    try {
      const j = await askJSON({
        system: systemPrompt(memoryContext(4000)),
        effort: "low",
        prompt: `Gestalte eine Karte vom Typ "${TYPES[mapState.type]}". Beschreibung der Spielleitung: "${mapState.desc || "frei, passend zur Kampagne"}".
Gib JSON mit genau diesen Feldern zurück:
{"title": string,
 "params": {"sea": 0-1 (Anteil Wasser), "mountains": 0-1, "forest": 0-1, "moisture": 0-1, "coast": "keine"|"nord"|"süd"|"ost"|"west", "river": bool},
 "names": {"cities": [8-12 Ortsnamen, wichtigster zuerst], "regions": [2-4 Regionen bzw. bei Städten Stadtviertel], "mountains": [2-3], "forests": [2-3], "waters": [2-3 Meere/Seen], "places": [bei Stadt/Dungeon: 6-12 besondere Orte bzw. Raumnamen in Reihenfolge]},
 "legend": [{"name": string, "text": "1-2 Sätze mit Spielaufhänger"}] (6-10 Einträge),
 "keywords": "kurze Schlagworte zum Gelände, z. B. hohlweg wald fluss ruine"}
Die Namen sollen zur Sprache und zum Ton der Kampagne passen.`,
      });
      Object.assign(mapState, j.params || {});
      mapState.names = j.names || {}; mapState.title = j.title || mapState.title; mapState.legend = j.legend || []; mapState.keywords = (j.keywords || "") + " " + mapState.desc;
      viewKarten(main);
      return;
    } catch (e) { toast(errMsg(e), "fehler"); }
    btn.disabled = false; btn.textContent = "Mit KI gestalten & beschriften";
  };
  draw();
  drawFogLayer();
}


// ======================================================================
// Ansicht: Handouts
// ======================================================================
const HANDOUT_FIELDS = [["kopf", "Kopf (Zeitung, Absender, System)"], ["datum", "Datum"], ["titel", "Titel / Anrede / Name"], ["untertitel", "Untertitel"], ["text", "Text"], ["unterschrift", "Unterschrift"], ["fusszeile", "Fußzeile / Nachsatz / Belohnung"]];
const HANDOUT_DEFAULT = { lovecraft: "telegramm", scifi: "terminal" };
let handoutState = null;
/** Öffnet den Handout-Generator mit fertigem Inhalt (z. B. aus dem Orakel). */
function openHandout(kind, data) {
  handoutState = { kind: HANDOUT_KINDS[kind] ? kind : "brief", seed: String(Math.floor(Math.random() * 99999)), wish: "", data: { ...HANDOUT_EMPTY, ...Object.fromEntries(HANDOUT_FIELDS.map(([f]) => [f, String(data?.[f] ?? "")])) } };
  go("handouts");
}

function viewHandouts(main) {
  if (!handoutState) handoutState = {
    kind: HANDOUT_DEFAULT[document.documentElement.dataset.theme] || "brief",
    seed: String(Math.floor(Math.random() * 99999)),
    data: { ...HANDOUT_EMPTY, datum: "Am dritten Tag des Nebelmonds", titel: "Werte Reisende,", text: "Beschreibe links, was in diesem Handout stehen soll – die KI schreibt es passend zu eurer Kampagne.\n\nDu kannst jedes Feld danach von Hand ändern.", unterschrift: "Ein Freund" },
  };
  const hs = handoutState;
  main.innerHTML = `
    <div class="karten-layout">
      <section class="karte steuer">
        <label>Art <select id="h-art">${Object.entries(HANDOUT_KINDS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
        <label>Was soll drinstehen?
          <textarea id="h-wunsch" rows="4" placeholder="z. B. Drohbrief an den Baron, unterschrieben mit einem Raben – deutet auf die Diebesgilde hin">${esc(hs.wish || "")}</textarea></label>
        <label>Bezug aus der Welt <select id="h-bezug"><option value="">– keiner –</option>${state.campaign.entities.map((e) => `<option value="${e.id}">${esc(ENTITY_TYPES[e.type] || e.type)}: ${esc(e.name)}</option>`).join("")}</select></label>
        <label><input type="checkbox" id="h-spoiler" checked> Nur Spielerwissen (keine Geheimnisse verraten)</label>
        <button id="h-ki">Mit KI schreiben</button>
        <details id="h-felder"><summary>Text bearbeiten</summary>
          ${HANDOUT_FIELDS.map(([k, l]) => `<label>${l} ${k === "text" ? `<textarea data-h="${k}" rows="7"></textarea>` : `<input data-h="${k}">`}</label>`).join("")}
        </details>
        <div class="zeile"><button id="h-alt" class="zweit">Neu altern</button><button id="h-png" class="zweit">⬇ PNG</button></div>
        <div class="zeile"><button id="h-druck" class="zweit">Drucken</button><button id="h-mem" class="zweit">Ins Gedächtnis</button></div>
        <div class="zeile"><button id="h-save" class="zweit">Ablegen</button><button id="h-zeigen" class="zweit">Zeigen</button></div>
        <div id="h-ablage"></div>
      </section>
      <section class="karte leinwand"><canvas id="h-canvas"></canvas></section>
    </div>`;
  const canvas = $("#h-canvas");
  const draw = () => drawHandout(canvas, hs.kind, hs.data, hs.seed);
  const fill = () => $$("[data-h]", main).forEach((el) => (el.value = hs.data[el.dataset.h] || ""));
  $("#h-art").value = hs.kind;
  fill(); draw();

  $("#h-art").onchange = (e) => { hs.kind = e.target.value; draw(); };
  $("#h-wunsch").oninput = (e) => (hs.wish = e.target.value);
  $$("[data-h]", main).forEach((el) => el.addEventListener("input", () => { hs.data[el.dataset.h] = el.value; draw(); }));
  $("#h-alt").onclick = () => { hs.seed = String(Math.floor(Math.random() * 99999)); draw(); };
  const fname = () => `handout-${(hs.data.titel || hs.data.kopf || hs.kind).replace(/[^\wäöüÄÖÜß-]+/g, "_").slice(0, 40)}.png`;
  $("#h-png").onclick = () => canvas.toBlob((b) => download(fname(), b));
  $("#h-druck").onclick = () => {
    const img = document.createElement("img"); img.id = "druck-bild"; img.src = canvas.toDataURL("image/png");
    document.body.appendChild(img); document.body.classList.add("druck-handout");
    const done = () => { img.remove(); document.body.classList.remove("druck-handout"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    img.onload = () => { window.print(); setTimeout(done, 1000); };
  };
  $("#h-zeigen").onclick = () => shareScene({ kind: "bild", title: hs.data.titel || "", src: canvas.toDataURL("image/jpeg", 0.88) }, "Handout");
  $("#h-mem").onclick = () => editEntity({ id: uid(), type: "gegenstand", name: `Handout: ${hs.data.titel || hs.data.kopf || HANDOUT_KINDS[hs.kind].name}`, text: handoutText(hs.kind, hs.data) }, null, true);

  const ablage = () => {
    $("#h-ablage").innerHTML = state.handouts.length
      ? `<h3>Abgelegt</h3><ul class="ablage">${state.handouts.slice().reverse().map((h) => `<li data-id="${h.id}"><button class="mini" data-act="laden">${esc(HANDOUT_KINDS[h.kind]?.name.split(" ")[0] || "")} ${esc(h.data.titel || h.data.kopf || "Ohne Titel")}</button><button class="mini" data-act="del" title="Löschen">✕</button></li>`).join("")}</ul>`
      : "";
  };
  ablage();
  $("#h-save").onclick = () => { state.handouts.push({ id: uid(), kind: hs.kind, seed: hs.seed, data: { ...hs.data }, ts: Date.now() }); save(); ablage(); toast("Handout abgelegt."); };
  $("#h-ablage").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const id = b.closest("li").dataset.id; const h = state.handouts.find((x) => x.id === id);
    if (b.dataset.act === "del") { if (confirm("Abgelegtes Handout löschen?")) { state.handouts = state.handouts.filter((x) => x.id !== id); save(); ablage(); } return; }
    Object.assign(hs, { kind: h.kind, seed: h.seed, data: { ...HANDOUT_EMPTY, ...h.data } });
    $("#h-art").value = hs.kind; fill(); draw();
  });

  $("#h-ki").onclick = async () => {
    if (needKey()) return;
    const k = HANDOUT_KINDS[hs.kind];
    const wish = $("#h-wunsch").value.trim() || "ein passendes Handout zur aktuellen Lage der Kampagne";
    const ref = state.campaign.entities.find((e) => e.id === $("#h-bezug").value);
    const btn = $("#h-ki"); btn.disabled = true; btn.textContent = "Schreibt …";
    try {
      const { system } = await buildSystem({ query: wish + (ref ? " " + ref.name : "") });
      const j = await askJSON({
        system,
        effort: "medium",
        prompt: `Schreibe ein Handout, das die Spielleitung den Spielern ausdruckt oder zeigt.
Art: ${k.name.replace(/^\S+\s/, "")}. ${k.hint}
Wunsch der Spielleitung: ${wish}
${ref ? `Bezug (aus dem Welt der Kampagne): [${ENTITY_TYPES[ref.type] || ref.type}] ${ref.name}: ${ref.text}\n` : ""}${$("#h-spoiler").checked ? "Das Handout ist für die SPIELER: Verrate nichts aus dem Kampagnengedächtnis, was die Figuren nicht wissen können (Geheimnisse, wahre Motive, Lösungen). Andeutungen und Hinweise sind erwünscht.\n" : ""}Passe Sprache, Ton und Epoche an Spielwelt und Art an. Der Text soll sich gut vorlesen lassen. Länge: Text höchstens ${hs.kind === "zeitung" ? 280 : 170} Wörter, Absätze mit \\n.
Antworte als JSON-Objekt: {"kopf": string, "datum": string, "titel": string, "untertitel": string, "text": string, "unterschrift": string, "fusszeile": string} – Felder, die nicht passen, als leerer String.`,
      });
      hs.data = { ...HANDOUT_EMPTY };
      for (const [f] of HANDOUT_FIELDS) if (typeof j?.[f] === "string") hs.data[f] = j[f];
      fill(); draw();
    } catch (e) { toast(errMsg(e), "fehler"); }
    btn.disabled = false; btn.textContent = "Mit KI schreiben";
  };
}

// ======================================================================
// Ansicht: Charaktere
// ======================================================================
const GENERIC_TEMPLATE = {
  system: "Generisch (W20)",
  sections: [
    { title: "Grunddaten", fields: [{ key: "name", label: "Name" }, { key: "spieler", label: "Spieler:in" }, { key: "volk", label: "Volk/Herkunft" }, { key: "klasse", label: "Klasse/Profession" }, { key: "stufe", label: "Stufe", type: "number" }, { key: "konzept", label: "Konzept", type: "textarea" }] },
    { title: "Attribute", fields: ["Stärke", "Geschick", "Konstitution", "Intelligenz", "Weisheit", "Charisma"].map((l) => ({ key: l.toLowerCase(), label: l, type: "number" })) },
    { title: "Werte", fields: [{ key: "lp", label: "Lebenspunkte", type: "number" }, { key: "ruestung", label: "Rüstung/Verteidigung", type: "number" }, { key: "ini", label: "Initiative", type: "number" }, { key: "bewegung", label: "Bewegung" }] },
    { title: "Fertigkeiten & Fähigkeiten", fields: [{ key: "fertigkeiten", label: "Fertigkeiten", type: "textarea" }, { key: "faehigkeiten", label: "Besondere Fähigkeiten/Zauber", type: "textarea" }] },
    { title: "Ausrüstung", fields: [{ key: "waffen", label: "Waffen", type: "textarea" }, { key: "ausruestung", label: "Ausrüstung", type: "textarea" }, { key: "geld", label: "Geld" }] },
    { title: "Hintergrund", fields: [{ key: "hintergrund", label: "Hintergrund", type: "textarea" }, { key: "ziele", label: "Ziele & Bindungen", type: "textarea" }, { key: "notizen", label: "Notizen", type: "textarea" }] },
  ],
};
const tpl = () => state.sheetTemplate || GENERIC_TEMPLATE;

let chSub = "liste", chOffen = "";
function viewCharaktere(main) {
  if (chSub === "neu") { main.innerHTML = `<p class="klein"><a href="#charaktere" id="wk-zur-liste">‹ Zurück zu den Charakteren</a></p><div id="wk"></div>`; $("#wk-zur-liste", main).onclick = (e) => { e.preventDefault(); chSub = "liste"; viewCharaktere(main); }; charakterWerkstatt($("#wk", main), main); return; }
  main.innerHTML = `
    <section class="karte">
      <div class="kopf"><h2>Charakterbögen</h2><div class="zeile">
        <button id="ch-erschaffen" title="Schritt für Schritt nach den Regeln deines Regelwerks">＋ Neuer Charakter</button>
        <details class="mehr"><summary class="mini">Schneller ▾</summary><div class="mehr-menue"><button class="mini" id="ch-gen">Aus Konzept erzeugen (KI)</button><button class="mini" id="ch-neu">Leerer Bogen</button>${state.campaigns.some((m) => !Camp.isActive(m.id)) ? `<button class="mini" id="k-kopie">⧉ Aus anderer Kampagne übernehmen</button>` : ""}</div></details></div></div>
      <p class="klein">Vorlage: <b>${esc(tpl().system)}</b> · <button class="mini" id="ch-tpl">Vorlage aus Regelwerk ableiten</button> <button class="mini" id="ch-tpl-reset">Generische Vorlage</button></p>
      <div id="ch-liste" class="charliste"></div>
    </section>
    <section id="ch-bogen"></section>`;
  const list = () => {
    $("#ch-liste").innerHTML = state.characters.length
      ? state.characters.map((c) => `<button class="charkarte" data-id="${c.id}"><b>${esc(c.data.name || "Ohne Namen")}</b><small>${esc([c.data.volk, c.data.klasse].filter(Boolean).join(" · "))}</small></button>`).join("")
      : '<p class="leer">Noch keine Charaktere.</p>';
  };
  list();
  $("#ch-liste").onclick = (e) => { const b = e.target.closest(".charkarte"); if (b) sheet(state.characters.find((c) => c.id === b.dataset.id), list); };
  $("#ch-erschaffen").onclick = () => { chSub = "neu"; viewCharaktere(main); };
  $("#k-kopie")?.addEventListener("click", () => kopiereCharaktere(main));
  $("#ch-neu").onclick = () => { const c = { id: uid(), data: {} }; state.characters.push(c); save(); list(); sheet(c, list); };
  $("#ch-tpl-reset").onclick = () => { state.sheetTemplate = null; save(); viewCharaktere(main); };
  $("#ch-tpl").onclick = async () => {
    if (needKey()) return;
    if (!state.docs.some((d) => d.kind === "regelwerk")) return toast("Lade zuerst ein Regelwerk in die Bibliothek.", "warn");
    toast("Leite Vorlage aus dem Regelwerk ab …");
    try {
      const hits = await search("Charakter Erschaffung Charakterbogen Attribute Eigenschaften Fertigkeiten Talente Lebenspunkte Lebensenergie character creation abilities skills hit points", { k: 14 });
      const j = await askJSON({
        system: systemPrompt(formatExcerpts(hits)),
        prompt: `Leite aus den Regelauszügen eine Charakterbogen-Vorlage ab. JSON: {"system": "Name des Regelsystems", "sections": [{"title": string, "fields": [{"key": "eindeutiger_schluessel_ohne_leerzeichen", "label": string, "type": "text"|"number"|"textarea"}]}]}. Nimm alle Attribute/Eigenschaften einzeln als number-Felder auf, abgeleitete Werte, Fertigkeiten (als textarea, wenn es sehr viele sind), Ausrüstung, Hintergrund. Das erste Feld muss key "name" haben.`,
      });
      if (!j.sections?.length) throw new Error("Keine Vorlage erkannt.");
      state.sheetTemplate = j; save(); toast(`Vorlage für „${j.system}" erstellt.`); viewCharaktere(main);
    } catch (e) { toast(errMsg(e), "fehler"); }
  };
  $("#ch-gen").onclick = () => {
    if (needKey()) return;
    dialog(`<h3>Charakter aus Konzept</h3>
      <label>Konzept <textarea id="d-konzept" rows="3" placeholder="z. B. listiger Halbling, ehemaliger Taschendieb, sucht seine Schwester"></textarea></label>
      <label>Stufe / Erfahrung <input id="d-stufe" value="Anfänger"></label>
      <label>Spieler:in <input id="d-spieler"></label>`, async () => {
      const konzept = $("#d-konzept").value, stufe = $("#d-stufe").value, spieler = $("#d-spieler").value;
      toast("Erzeuge Charakter …");
      try {
        const hits = scopeDocs().length ? await scopedSearch("Charakter Erschaffung Startwerte Ausrüstung " + konzept, { k: 10 }) : [];
        const fields = tpl().sections.flatMap((s) => s.fields.map((f) => `${f.key} (${f.label}${f.type === "number" ? ", Zahl" : ""})`));
        const j = await askJSON({
          system: systemPrompt(memoryContext(3000) + "\n\n" + formatExcerpts(hits)),
          prompt: `Erstelle einen regelkonformen Charakter für das System „${tpl().system}". Konzept: ${konzept}. Stufe: ${stufe}. Spieler:in: ${spieler || "-"}.\nGib ein flaches JSON-Objekt mit genau diesen Schlüsseln zurück: ${fields.join(", ")}.\nZahlenfelder als Zahl. Halte dich an Erschaffungsregeln aus den Auszügen, wenn vorhanden. Unter "notizen" (falls vorhanden) kurz erklären, wie die Werte zustande kamen und welche Regeln geprüft werden sollten.`,
        });
        const c = { id: uid(), data: j }; state.characters.push(c); save(); list(); sheet(c, list);
      } catch (e) { toast(errMsg(e), "fehler"); }
    }, "Erzeugen");
  };
  if (chOffen) { const c = state.characters.find((x) => x.id === chOffen); chOffen = ""; if (c) sheet(c, list); }
}

// ---------- Charakter-Werkstatt: Schritt für Schritt, mit festen Rechnungen und optionaler KI ----------
let wk = null; // { sys, schritt, w }
const SCHRITT = { system: "Regelwerk", konzept: "Konzept", volk: "Volk", klasse: "Klasse", hintergrund: "Hintergrund", attribute: "Werte", fertigkeiten: "Fertigkeiten", ausruestung: "Ausrüstung", geschichte: "Geschichte", pruefen: "Prüfen", beruf: "Beruf", herkunft: "Herkunft", abgeleitet: "Abgeleitete Werte", ahnen: "Abstammung", klassepf: "Klasse", hgpf: "Hintergrund", boosts: "Attribute", fertigpf: "Fertigkeiten", talentepf: "Talente" };
function charakterWerkstatt(el, main) {
  if (!wk) wk = { sys: (SYSTEME[state.campaign.system] ? state.campaign.system : state.campaign.system?.startsWith("k:") && state.kataloge?.[state.campaign.system.slice(2)] ? state.campaign.system : "") || systemFuer(state.docs.map((d) => d.name)) || "dnd5e", schritt: 0, w: { attr: {}, methode: "", fertigkeiten: [], freiFertig: [], freiBoni: [], wahl: {}, abg: {} } };
  const S = () => SYSTEME[wk.sys] || (state.kataloge?.[String(wk.sys).slice(2)] ? katalogProfil(state.kataloge[String(wk.sys).slice(2)]) : SYSTEME.dnd5e), w = wk.w;
  const label = (k) => (k.startsWith("kat:") ? S().kategorien.find((x) => "kat:" + x.key === k)?.bezeichnung || "Auswahl" : SCHRITT[k] || k);
  const schritte = () => S().schritte;
  const ist = () => schritte()[wk.schritt];
  const opt = (liste, sel, leer = "– wählen –") => `<option value="">${leer}</option>${Object.entries(liste).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(v.name)}</option>`).join("")}`;
  const sich = () => { try { return S().berechne(w); } catch { return {}; } };
  const attrTab = () => { const d = sich(); return `<div class="tabelle-scroll"><table class="tabelle attr-tab"><tr><th></th>${S().attribute.map(([, n, k]) => `<th title="${esc(n)}">${k}</th>`).join("")}</tr><tr><td>Wert</td>${S().attribute.map(([a]) => `<td>${d[a] || "–"}</td>`).join("")}</tr>${["dnd5e", "pf2"].includes(wk.sys) ? `<tr><td>Mod.</td>${S().attribute.map(([a]) => `<td>${d[a + "_mod"] !== undefined ? vz(d[a + "_mod"]) : "–"}</td>`).join("")}</tr>` : ""}</table></div>`; };
  const kiKnopf = (id, text) => `<button class="zweit" id="${id}" ${hasKey() ? "" : "title=\"Braucht einen KI-Zugang\""}>${text}</button>`;
  const kontext = async (frage) => { const hits = scopeDocs().length ? await scopedSearch(frage, { k: 6 }) : []; return memoryContext(2500) + "\n\n" + formatExcerpts(hits); };

  const infoText = (sys) => {
    const kat = sys.katalog, an = analyseSchaetzung(true);
    if (sys.id === "pf2") return `<p><b>Dieses Regelwerk ist zum großen Teil fest eingebaut</b> (offene ORC-Lizenz): sechs Abstammungen, zwölf Klassen, alle Attributssteigerungen und die Rechnungen für Stufe 1.</p><p>Nicht eingebaut sind Hintergründe, Talente, Zauber und Klassenmerkmale – die trägst du aus deinem Regelwerk ein. Wenn du dein Pathfinder-Regelwerk in die Bibliothek lädst, kann dir die KI dabei helfen (Vorschlag für Ausrüstung, Regelcheck mit Seitenzahl).</p><p class="klein">Stufe 1, Regeln der Player-Core-Fassung (Remaster). Stimmen Werte in deiner Ausgabe anders, ändere sie auf dem Bogen.</p>`;
    if (sys.stufe === "offen") return `<p><b>Dieses Regelwerk ist fest eingebaut.</b> Die Auswahllisten (Völker, Klassen, Hintergrund) und alle Rechnungen sind vorbereitet; du brauchst weder ein Buch noch die KI. Das geht, weil das SRD frei lizenziert ist.</p><p class="klein">Der Assistent zeigt nur den Inhalt der offenen Fassung. Alles Weitere aus deinem Regelwerk (weitere Klassen, Untervölker, Zauber) trägst du von Hand ein.</p>`;
    if (sys.stufe === "analyse") return `<p><b>Aus deinem Regelwerk analysiert</b> („${esc(kat.name)}“, ${new Date(kat.erstellt).toLocaleDateString("de-DE")}${kat.bogenName ? `, Bogen „${esc(kat.bogenName)}“` : ""}).</p><p class="klein">Die Listen und Seitenzahlen stammen aus gezielt gelesenen Stellen des Buches und können unvollständig sein. Fehlt etwas, nimm bei der Auswahl „Anderes“ und trage es selbst ein. Formeln sind Hinweise mit Seitenzahl und werden nicht automatisch gerechnet. Du kannst die Analyse im Schritt „Regelwerk“ erneuern.</p>`;
    return `<p><b>Für dieses Regelwerk sind keine Listen eingebaut.</b> Es ist nicht frei lizenziert, deshalb darf die App seine Inhalte nicht mitliefern. Eingebaut sind nur Werte, Schritte und Rechenformeln.</p>
      <p>So bekommst du trotzdem Auswahllisten und Hilfe der KI: Lade dein <b>Regelwerk</b> und, wenn dabei, den <b>Charakterbogen</b> in die Bibliothek (Kampagnen → Dokumente oder Bibliothek). Im Schritt „Regelwerk“ startest du dann einmal die <b>Analyse</b> (${an.usd ? `etwa ${Costs.usd(an.usd[0])} bis ${Costs.usd(an.usd[1])}, ` : ""}${an.requests} Anfragen mit dem günstigen Lesemodell). Danach sind Schritte, Klassen/Berufe, Werte und Formeln samt Seitenzahlen auf diesem Gerät gespeichert und der Assistent ist sofort bereit.</p>
      <p class="klein">Die Daten bleiben bei dir und sind nicht Teil der App.</p>`;
  };
  const render = () => {
    const sys = S(), id = ist(), pruef = sys.pruefe(w);
    el.innerHTML = `
      <section class="karte wk">
        <div class="wk-kopf"><h2>Charakter erschaffen</h2><button class="info-i ${sys.stufe === "offen" ? "" : "hinweis-punkt"}" id="wk-i" aria-label="Info zu diesem Regelwerk" aria-expanded="${!!wk.info}" title="Info zu diesem Regelwerk">i</button></div>
        <div class="wk-info" id="wk-info" ${wk.info ? "" : "hidden"}>${infoText(sys)}</div>
        <nav class="wk-schritte" aria-label="Schritte">${schritte().map((k, i) => `<button class="chip ${i === wk.schritt ? "an" : ""}" data-schritt="${i}">${i + 1} ${esc(label(k))}</button>`).join("")}</nav>
        <div id="wk-inhalt"></div>
        <div class="zeile wk-nav"><button class="zweit" id="wk-zurueck" ${wk.schritt ? "" : "disabled"}>‹ Zurück</button>${wk.schritt < schritte().length - 1 ? `<button id="wk-weiter">Weiter ›</button>` : ""}<button class="zweit" id="wk-neu" title="Alle Eingaben dieses Assistenten verwerfen">Neu beginnen</button></div>
      </section>`;
    const box = $("#wk-inhalt", el);
    $("#wk-i", el).onclick = () => { wk.info = !wk.info; $("#wk-info", el).hidden = !wk.info; $("#wk-i", el).setAttribute("aria-expanded", !!wk.info); };
    $$("[data-schritt]", el).forEach((b) => (b.onclick = () => { wk.schritt = Number(b.dataset.schritt); render(); }));
    $("#wk-zurueck", el).onclick = () => { wk.schritt--; render(); };
    $("#wk-weiter")?.addEventListener("click", () => { wk.schritt++; render(); });
    $("#wk-neu", el).onclick = () => { if (confirm("Alle Eingaben verwerfen und von vorn beginnen?")) { wk = null; charakterWerkstatt(el, main); } };
    const neu = () => { const y = el.scrollTop; render(); void y; };
    (SCHRITTE[id] || (id.startsWith("kat:") && SCHRITTE.kat))?.(box, sys, pruef, neu, id);
  };

  const SCHRITTE = {
    system(box, sys) {
      box.innerHTML = `<p class="klein">Für welches Regelwerk? Die Rechnungen (Modifikatoren, Trefferpunkte …) sind fest eingebaut, nicht von der KI.</p>
        <div class="k-wege">${Object.values(SYSTEME).map((x) => `<label class="k-weg"><input type="radio" name="wk-sys" value="${x.id}" ${x.id === wk.sys ? "checked" : ""}><b>${esc(x.name)}</b><small>${x.hinweis ? x.hinweis : x.stufe === "offen" ? "Alle Auswahllisten (Völker, Klassen, Hintergrund) sind eingebaut – ohne KI und ohne Buch." : "Nur das Gerüst: Werte, Schritte und Rechnungen. Auswahllisten wie Berufe stehen im Regelwerk – dort nachschlagen und eintragen."}</small></label>`).join("")}</div>
        ${Object.values(state.kataloge || {}).length ? `<h3>Aus deinen Büchern analysiert</h3><div class="k-wege">${Object.values(state.kataloge).map((k) => `<label class="k-weg"><input type="radio" name="wk-sys" value="k:${k.docId}" ${wk.sys === "k:" + k.docId ? "checked" : ""}><b>${esc(k.name)}</b><small>${k.kategorien.map((x) => esc(x.bezeichnung)).join(", ") || "Werte und Formeln"} · analysiert am ${new Date(k.erstellt).toLocaleDateString("de-DE")}</small></label>`).join("")}</div>` : ""}
        <h3>Eigenes Regelwerk analysieren</h3>
        <div class="hinweis wk-voraus"><b>Zuerst hochladen:</b> Die Analyse liest ein Regelwerk, das schon in deiner Bibliothek liegt (PDF, TXT, Markdown oder HTML). Lade es hier hoch – am besten gleich den Charakterbogen dazu, falls es einen gibt.
          <div class="zeile"><label class="datei">Regelwerk oder Bogen hochladen<input type="file" id="an-upload" multiple accept=".pdf,.txt,.md,.markdown,.html,.htm"></label><span id="an-upload-status" class="klein"></span></div>
          <small>Bei eingescannten PDFs musst du die Seiten zuerst lesen lassen (Dialog erscheint nach dem Hochladen).</small></div>
        ${state.docs.some((d) => d.chunks > 0) ? `<div class="wk-analyse">
          <label>Regelwerk <select id="an-doc">${state.docs.filter((d) => d.chunks > 0).map((d) => `<option value="${d.id}" ${d.scan?.pending?.length ? "disabled" : ""}>${esc(d.name)}${d.scan?.pending?.length ? " – Scan noch nicht gelesen" : ""}</option>`).join("")}</select></label>
          <label>Charakterbogen (optional) <select id="an-bogen"><option value="">– keiner –</option>${state.docs.filter((d) => d.chunks > 0).map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
          <p class="klein" id="an-schaetz"></p><div class="zeile"><button id="an-los">Analyse starten</button><button class="zweit" id="an-stopp" hidden>Abbrechen</button></div><p class="klein" id="an-status"></p></div>`
          : `<p class="klein">Noch nichts hochgeladen – sobald ein Buch da ist, erscheint hier die Auswahl mit Kostenschätzung. Du kannst Bücher auch in der <a href="#bibliothek">Bibliothek</a> oder unter Kampagnen → Dokumente hochladen.</p>`}
        ${systemFuer(state.docs.map((d) => d.name)) ? `<p class="klein">Zu deinen geladenen Büchern passt: <b>${esc(SYSTEME[systemFuer(state.docs.map((d) => d.name))].name)}</b>.</p>` : ""}
        ${sys.lizenz ? `<details class="klein"><summary>Lizenzhinweis</summary><p>${esc(sys.lizenz)}</p></details>` : ""}`;
      $("#an-upload", box).onchange = async (e) => {
        const st = $("#an-upload-status", box);
        for (const f of e.target.files) {
          try {
            st.textContent = `Lese „${f.name}“ …`;
            const r = await importFile(f, "regelwerk", (i, n) => (st.textContent = `Lese „${f.name}“: Seite ${i} von ${n}`));
            (state.campaign.docIds ||= []).push(r.id); save();
            toast(r.scan ? `„${f.name}“ ist eingescannt: ${r.scan} Seiten ohne Text. Lies die Seiten zuerst.` : `„${f.name}“ ist hochgeladen (${r.pages} Seiten). Jetzt unten auswählen und analysieren.`);
            if (r.scan) scanDialog(r.id, render);
          } catch (err) { toast(`${f.name}: ${errMsg(err)}`, "fehler"); }
        }
        render();
      };
      const an = $("#an-los", box);
      if (an) {
        const schaetz = () => { const e = analyseSchaetzung(!!$("#an-bogen", box).value); $("#an-schaetz", box).textContent = `${e.requests} KI-Anfragen${e.usd ? `, geschätzt ${Costs.usd(e.usd[0])} bis ${Costs.usd(e.usd[1])} (günstiges Lesemodell)` : " beim kostenlosen Anbieter"}. Es werden gezielt die Stellen zur Charaktererschaffung gelesen, nicht das ganze Buch.`; };
        schaetz(); $("#an-bogen", box).onchange = schaetz;
        let ctl = null;
        $("#an-stopp", box).onclick = () => ctl?.abort();
        an.onclick = async () => {
          if (needKey()) return;
          const dok = $("#an-doc", box).value, bogen = $("#an-bogen", box).value, e = analyseSchaetzung(!!bogen);
          if (!confirm(`„${state.docs.find((d) => d.id === dok).name}“ analysieren?\n\n${e.requests} KI-Anfragen${e.usd ? `, geschätzt ${Costs.usd(e.usd[0])} bis ${Costs.usd(e.usd[1])}` : ""}. Das Ergebnis wird auf diesem Gerät gespeichert; du kannst abbrechen.`)) return;
          ctl = new AbortController(); an.disabled = true; $("#an-stopp", box).hidden = false;
          try {
            const k = await analysiere(dok, bogen, { signal: ctl.signal, onProgress: (t) => ($("#an-status", box).textContent = t) });
            wk.sys = "k:" + k.docId; wk.schritt = 0; wk.w = { attr: {}, methode: "", fertigkeiten: [], freiFertig: [], freiBoni: [], wahl: {}, abg: {} }; wk.info = true;
            toast(`„${k.name}“ ist analysiert: ${k.kategorien.map((x) => `${x.eintraege.length} ${x.bezeichnung}`).join(", ") || "Werte und Formeln"}.`); render();
          } catch (err) { toast(ctl.signal.aborted ? "Abgebrochen – es wurde nichts gespeichert." : errMsg(err), ctl.signal.aborted ? "info" : "fehler"); an.disabled = false; $("#an-stopp", box).hidden = true; $("#an-status", box).textContent = ""; }
        };
      }
      $$("[name=wk-sys]", box).forEach((r) => (r.onchange = () => { wk.sys = r.value; wk.schritt = 0; wk.w = { attr: {}, methode: "", fertigkeiten: [], freiFertig: [], freiBoni: [], wahl: {}, abg: {} }; render(); }));
    },
    konzept(box) {
      box.innerHTML = `<label>Name <input id="wk-name" value="${esc(w.name || "")}" placeholder="z. B. Mara Eisenfaust"></label>
        <label>Konzept <textarea id="wk-konzept" rows="3" placeholder="Wer ist die Figur, was treibt sie an? Ein, zwei Sätze genügen.">${esc(w.konzept || "")}</textarea></label>
        <div class="zeile">${kiKnopf("wk-ideen", "KI: drei Vorschläge")}</div><div id="wk-ideenliste"></div>`;
      $("#wk-name", box).oninput = (e) => (w.name = e.target.value);
      $("#wk-konzept", box).oninput = (e) => (w.konzept = e.target.value);
      $("#wk-ideen", box).onclick = async (e) => {
        if (needKey()) return; const b = e.currentTarget; b.disabled = true; b.textContent = "Denkt nach …";
        try {
          const j = await askJSON({ system: systemPrompt(await kontext("Charakter Erschaffung " + sys0())), maxTokens: 2000, effort: "low", prompt: `Schlage drei deutlich verschiedene Spielercharakter-Konzepte für „${S().name}“ vor, passend zur Kampagne.${w.konzept ? ` Vorgabe der Spielerin/des Spielers: ${w.konzept}` : ""}\nJSON-Array: [{"name": string, "konzept": "2 Sätze"}]` });
          const l = (Array.isArray(j) ? j : j.konzepte || []).filter((x) => x?.name).slice(0, 3);
          $("#wk-ideenliste", box).innerHTML = l.map((x, i) => `<div class="treffer"><b>${esc(x.name)}</b><p>${esc(x.konzept || "")}</p><button class="mini" data-i="${i}">Übernehmen</button></div>`).join("");
          $$("#wk-ideenliste [data-i]", box).forEach((bt) => (bt.onclick = () => { const x = l[Number(bt.dataset.i)]; w.name = x.name; w.konzept = x.konzept || ""; render(); }));
        } catch (err) { toast(errMsg(err), "fehler"); }
        b.disabled = false; b.textContent = "KI: drei Vorschläge";
      };
      function sys0() { return ""; }
    },
    volk(box, sys, _p, neu) {
      const o = sys.optionen.volk, v = o[w.volk], u = v?.unter;
      box.innerHTML = `<label>Volk <select id="wk-volk">${opt(o, w.volk)}</select></label>
        ${v ? `<div class="treffer"><b>${esc(v.name)}</b><p class="klein">Attribute: ${Object.entries(v.boni).map(([a, n]) => `${sys.attribute.find((x) => x[0] === a)[2]} +${n}`).join(", ")}${v.frei ? ` und zwei weitere je +1` : ""} · Bewegung ${v.tempo} · Größe ${v.groesse}<br>Sprachen: ${esc(v.sprachen)}<br>Merkmale: ${esc(v.merkmale)}</p></div>` : ""}
        ${u ? `<label>Untervolk <select id="wk-unter"><option value="">– keins –</option>${Object.entries(u).map(([k, x]) => `<option value="${k}" ${w.unter === k ? "selected" : ""}>${esc(x.name)} (${Object.entries(x.boni).map(([a, n]) => `${sys.attribute.find((y) => y[0] === a)[2]} +${n}`).join(", ")})</option>`).join("")}</select></label>` : ""}
        ${v?.frei ? `<p>Wähle ${v.frei} Attribute für je +1 (nicht Charisma):</p><div class="wk-checks">${sys.attribute.filter(([a]) => a !== "cha").map(([a, n]) => `<label><input type="checkbox" data-frei="${a}" ${w.freiBoni.includes(a) ? "checked" : ""}> ${n}</label>`).join("")}</div>` : ""}
        <p class="klein">Merkmale im Detail (Seitenzahl) stehen in deinem Regelwerk.</p>`;
      $("#wk-volk", box).onchange = (e) => { w.volk = e.target.value; w.unter = ""; w.freiBoni = []; neu(); };
      $("#wk-unter", box)?.addEventListener("change", (e) => { w.unter = e.target.value; neu(); });
      $$("[data-frei]", box).forEach((c) => (c.onchange = () => { const a = c.dataset.frei; w.freiBoni = c.checked ? [...w.freiBoni, a] : w.freiBoni.filter((x) => x !== a); if (w.freiBoni.length > v.frei) { w.freiBoni.shift(); } neu(); }));
    },
    klasse(box, sys, _p, neu) {
      const o = sys.optionen.klasse, k = o[w.klasse];
      box.innerHTML = `<label>Klasse <select id="wk-klasse">${opt(o, w.klasse)}</select></label>
        ${k ? `<div class="treffer"><b>${esc(k.name)}</b><p class="klein">Trefferwürfel 1W${k.w} · Rettungswürfe ${k.rw.map((a) => sys.attribute.find((x) => x[0] === a)[2]).join(" und ")}${k.zau ? ` · Zauberattribut ${sys.attribute.find((x) => x[0] === k.zau)[2]}` : ""}<br>Rüstung: ${esc(k.rue)}<br>Waffen: ${esc(k.waf)}<br>Merkmale (Stufe 1): ${esc(k.m)}</p></div>` : ""}
        <p class="klein">Die Fertigkeiten dieser Klasse wählst du im Schritt „Fertigkeiten“. Die Stufe ist 1.</p>`;
      $("#wk-klasse", box).onchange = (e) => { w.klasse = e.target.value; w.fertigkeiten = []; neu(); };
    },
    hintergrund(box, sys, _p, neu) {
      const o = sys.optionen.hintergrund, h = o[w.hintergrund];
      box.innerHTML = `<label>Hintergrund <select id="wk-hg">${opt(o, w.hintergrund)}</select></label>
        ${h ? `<div class="treffer"><b>${esc(h.name)}</b><p class="klein">${h.fertig ? `Fertigkeiten: ${h.fertig.map((x) => F5.find((y) => y[0] === x)[1]).join(", ")}` : `Zwei Fertigkeiten deiner Wahl`} · Sprachen: ${esc(h.sprachen)} · Merkmal: ${esc(h.merkmal)}</p></div>` : ""}
        <p class="klein">Die offene Regelfassung (SRD) enthält nur den Hintergrund „Akolyth“. Für jeden anderen aus deinem Regelwerk nimm „Eigener Hintergrund“ und trage die zwei Fertigkeiten ein.</p>`;
      $("#wk-hg", box).onchange = (e) => { w.hintergrund = e.target.value; w.freiFertig = []; neu(); };
    },
    attribute(box, sys, _p, neu) {
      const A = sys.attribute, m = w.methode || "";
      if (m === "punkte") for (const [a] of A) w.attr[a] ??= 8; // Startwert 8, damit die Tabelle gleich stimmt
      box.innerHTML = `<label>Wie legst du die Werte fest? <select id="wk-meth"><option value="">– wählen –</option>${sys.methoden.map((x) => `<option value="${x.id}" ${x.id === m ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label><div id="wk-attr"></div>${w.methode ? attrTab() : ""}
        ${sys.id === "dnd5e" ? `<p class="klein">Volks-Boni werden automatisch addiert (Tabelle unten zeigt Endwerte).</p>` : ""}`;
      $("#wk-meth", box).onchange = (e) => { w.methode = e.target.value; w.attr = {}; w.pool = null; neu(); };
      const ziel = $("#wk-attr", box);
      const setze = (a, v) => { w.attr[a] = v; neu(); };
      if (m === "standard") {
        const benutzt = Object.values(w.attr);
        ziel.innerHTML = `<div class="wk-grid">${A.map(([a, n]) => `<label>${n}<select data-a="${a}"><option value="">–</option>${STANDARD5.map((x) => `<option value="${x}" ${w.attr[a] === x ? "selected" : ""} ${benutzt.filter((y) => y === x).length && w.attr[a] !== x ? "disabled" : ""}>${x}</option>`).join("")}</select></label>`).join("")}</div>`;
        $$("[data-a]", ziel).forEach((s2) => (s2.onchange = () => { if (s2.value) w.attr[s2.dataset.a] = Number(s2.value); else delete w.attr[s2.dataset.a]; neu(); }));
      } else if (m === "punkte") {
        for (const [a] of A) w.attr[a] ??= 8;
        const rest = 27 - Object.values(w.attr).reduce((x, y) => x + (PUNKTEKAUF[y] ?? 0), 0);
        ziel.innerHTML = `<p><b>${rest}</b> von 27 Punkten übrig</p><div class="wk-grid punkte">${A.map(([a, n]) => `<div class="wk-punkt"><span>${n}</span><button class="mini zweit" data-m="${a}" aria-label="${n} senken">−</button><b>${w.attr[a]}</b><button class="mini zweit" data-p="${a}" aria-label="${n} erhöhen">＋</button></div>`).join("")}</div><p class="klein">Werte von 8 bis 15; ab 14 kostet jeder Punkt mehr (Tabelle im Regelwerk: 8→0, 9→1 … 13→5, 14→7, 15→9).</p>`;
        $$("[data-m]", ziel).forEach((b) => (b.onclick = () => { const a = b.dataset.m; if (w.attr[a] > 8) setze(a, w.attr[a] - 1); }));
        $$("[data-p]", ziel).forEach((b) => (b.onclick = () => { const a = b.dataset.p, nx = w.attr[a] + 1; if (nx <= 15 && (PUNKTEKAUF[nx] - PUNKTEKAUF[w.attr[a]]) <= rest) setze(a, nx); }));
      } else if (m === "wuerfeln" && sys.id === "dnd5e") {
        if (!w.pool) w.pool = null;
        const rolle = () => { w.pool = Array.from({ length: 6 }, () => { const d = wuerfel(4, 6).sort((x, y) => x - y); return { wert: d[1] + d[2] + d[3], wurf: d }; }); w.attr = {}; neu(); };
        ziel.innerHTML = `<div class="zeile"><button id="wk-wuerfeln">${w.pool ? "Neu würfeln" : "Würfeln"}</button></div>${w.pool ? `<p class="klein">Ergebnisse (4W6, der niedrigste fällt weg): ${w.pool.map((p) => `<b>${p.wert}</b> (${p.wurf.join(",")})`).join(" · ")}</p><div class="wk-grid">${A.map(([a, n]) => `<label>${n}<select data-a="${a}"><option value="">–</option>${[...new Set(w.pool.map((p) => p.wert))].sort((x, y) => y - x).map((x) => `<option value="${x}" ${w.attr[a] === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>`).join("")}</div>` : ""}`;
        $("#wk-wuerfeln", ziel).onclick = rolle;
        $$("[data-a]", ziel).forEach((s2) => (s2.onchange = () => { if (s2.value) w.attr[s2.dataset.a] = Number(s2.value); else delete w.attr[s2.dataset.a]; neu(); }));
      } else if (m === "wuerfeln" && sys.id === "coc7") {
        ziel.innerHTML = `<div class="zeile"><button id="wk-wuerfeln">${Object.keys(w.attr).length ? "Alle neu würfeln" : "Alle Merkmale würfeln"}</button></div><div class="wk-grid">${A.map(([a, n]) => `<label>${n}<input type="number" data-a="${a}" value="${w.attr[a] ?? ""}"></label>`).join("")}<label>Glück <input type="number" id="wk-glueck" value="${w.glueck ?? ""}"></label></div><button class="mini zweit" id="wk-glueck-w">Glück würfeln (3W6×5)</button>`;
        $("#wk-wuerfeln", ziel).onclick = () => { for (const [a] of A) w.attr[a] = wuerfleCoc(a); neu(); };
        $("#wk-glueck-w", ziel).onclick = () => { w.glueck = wuerfel(3, 6).reduce((x, y) => x + y, 0) * 5; neu(); };
        $("#wk-glueck", ziel).onchange = (e) => (w.glueck = Number(e.target.value));
        $$("[data-a]", ziel).forEach((i) => (i.onchange = () => { w.attr[i.dataset.a] = Number(i.value); neu(); }));
      } else if (/^m\d/.test(m)) {
        const me = sys.methoden.find((x) => x.id === m);
        ziel.innerHTML = `<p class="klein">${esc(me.beschreibung || "")}${me.seite ? ` (S. ${me.seite})` : ""}</p><div class="wk-grid">${A.map(([a, n]) => `<label>${n}<span class="wk-zeile"><input type="number" data-a="${a}" value="${w.attr[a] ?? ""}">${me.wurf ? `<button class="mini zweit" data-w="${a}" title="${esc(me.wurf)} würfeln" aria-label="${n} würfeln">🎲</button>` : ""}</span></label>`).join("")}</div>`;
        $$("[data-a]", ziel).forEach((i) => (i.onchange = () => { w.attr[i.dataset.a] = Number(i.value); neu(); }));
        $$("[data-w]", ziel).forEach((b) => (b.onclick = () => { try { w.attr[b.dataset.w] = roll(me.wurf).total; neu(); } catch { toast("Der Würfelausdruck „" + me.wurf + "“ ließ sich nicht würfeln – bitte von Hand eintragen.", "warn"); } }));
      } else if (m) {
        ziel.innerHTML = `<div class="wk-grid">${A.map(([a, n]) => `<label>${n}<input type="number" data-a="${a}" value="${w.attr[a] ?? ""}"></label>`).join("")}</div>`;
        $$("[data-a]", ziel).forEach((i) => (i.onchange = () => { w.attr[i.dataset.a] = Number(i.value); neu(); }));
      }
    },
    kat(box, sys, _p, neu, id) {
      const k = sys.kategorien.find((x) => "kat:" + x.key === id); if (!k) return;
      const sel = w.wahl[k.key] || "", e = k.eintraege.find((x) => x.name === sel);
      box.innerHTML = `<label>${esc(k.bezeichnung)} <select id="wk-kat"><option value="">– wählen –</option>${k.eintraege.map((x) => `<option value="${esc(x.name)}" ${x.name === sel ? "selected" : ""}>${esc(x.name)}${x.seite ? ` (S. ${x.seite})` : ""}</option>`).join("")}<option value="__anderes" ${sel && !e ? "selected" : ""}>Anderes (selbst eintragen) …</option></select></label>
        ${e ? `<div class="treffer"><b>${esc(e.name)}</b><p class="klein">${esc(e.beschreibung || "")}${e.seite ? ` · Regelwerk S. ${e.seite}` : ""}</p></div>` : ""}
        ${sel && !e ? `<label>Eigener Eintrag <input id="wk-kat-frei" value="${sel === "__anderes" ? "" : esc(sel)}"></label>` : ""}
        <p class="klein">${k.eintraege.length} Einträge aus deinem Buch gelesen. Die Beschreibung ist eine Kurzfassung – Einzelheiten stehen auf der angegebenen Seite.</p>`;
      $("#wk-kat", box).onchange = (ev) => { w.wahl[k.key] = ev.target.value === "__anderes" ? "__anderes" : ev.target.value; neu(); };
      $("#wk-kat-frei", box)?.addEventListener("input", (ev) => (w.wahl[k.key] = ev.target.value || "__anderes"));
    },
    abgeleitet(box, sys) {
      const l = sys.katalog.abgeleitet;
      box.innerHTML = `<p class="klein">So berechnet dein Regelwerk diese Werte. Die App rechnet hier nicht selbst: Lies die Formel, trage das Ergebnis ein – oder lass dir von der KI einen Vorschlag machen und prüfe ihn.</p>
        ${l.map((x) => `<label>${esc(x.name)} <small>${esc(x.formel || "")}${x.seite ? ` (S. ${x.seite})` : ""}</small><input data-abg="${x.k}" value="${esc(w.abg[x.k] ?? "")}"></label>`).join("")}
        <div class="zeile">${kiKnopf("wk-abg-ki", "KI: Werte vorschlagen")}</div>`;
      $$("[data-abg]", box).forEach((i) => (i.oninput = () => (w.abg[i.dataset.abg] = i.value)));
      $("#wk-abg-ki", box).onclick = async (e) => {
        if (needKey()) return; const b = e.currentTarget; b.disabled = true; b.textContent = "Rechnet …";
        try {
          const d = sich();
          const j = await askJSON({ system: systemPrompt(""), effort: "low", maxTokens: 1500, prompt: `Berechne die abgeleiteten Werte dieses Charakters nach den angegebenen Formeln („${sys.katalog.name}“). Rechne sorgfältig; ist ein Wert nicht aus den Angaben ableitbar, lass ihn leer.\nCHARAKTER: ${JSON.stringify(d).slice(0, 2500)}\nFORMELN: ${JSON.stringify(l.map((x) => ({ k: x.k, name: x.name, formel: x.formel }))).slice(0, 3000)}\nJSON-Objekt: {"<k>": Zahl oder Text}` });
          for (const x of l) if (j?.[x.k] !== undefined && j[x.k] !== "") w.abg[x.k] = j[x.k];
          toast("Vorschläge eingetragen – bitte prüfen."); render();
        } catch (err) { toast(errMsg(err), "fehler"); b.disabled = false; b.textContent = "KI: Werte vorschlagen"; }
      };
    },
    ahnen(box, sys, _p, neu) {
      const o = sys.optionen.volk, v = o[w.volk], fix = new Set(v?.boosts || []), A = (a) => AP.find((x) => x[0] === a)[1];
      w.ahnFrei = (w.ahnFrei || []).filter((a) => !fix.has(a));
      box.innerHTML = `<label>Abstammung <select id="wk-ahn">${opt(o, w.volk)}</select></label>
        ${v ? `<div class="treffer"><b>${esc(v.name)}</b><p class="klein">Trefferpunkte der Abstammung: ${v.eigen ? "" : v.hp} · Bewegung ${v.eigen ? "" : v.tempo} · Größe ${v.eigen ? "" : v.groesse}<br>Feste Attributssteigerungen: ${v.boosts.length ? v.boosts.map(A).join(", ") : "keine"} · freie: ${v.frei}</p></div>
          ${v.eigen ? `<label>Name der Abstammung <input id="wk-ahn-name" value="${esc(w.ahnName || "")}"></label><label>Trefferpunkte der Abstammung <input id="wk-ahn-hp" type="number" value="${w.ahnHp ?? ""}"></label><label>Bewegungsrate <input id="wk-ahn-tempo" value="${esc(w.ahnTempo || "")}"></label>` : ""}
          <p>Wähle ${v.frei} Attribut${v.frei === 1 ? "" : "e"} für die freie${v.frei === 1 ? "" : "n"} Steigerung${v.frei === 1 ? "" : "en"} <small>(${w.ahnFrei.length}/${v.frei})</small>:</p>
          <div class="wk-checks">${AP.filter(([a]) => !fix.has(a)).map(([a, n]) => `<label><input type="checkbox" data-af="${a}" ${w.ahnFrei.includes(a) ? "checked" : ""}> ${n}</label>`).join("")}</div>
          <label>Erbe <input id="wk-erbe" value="${esc(w.erbe || "")}" placeholder="z. B. Felsenzwerg – aus deinem Regelwerk"></label>
          <p class="klein">Abstammungstalent und Erbe wählst du im Regelwerk; den Namen trägst du hier ein, das Talent im Schritt „Talente“.</p>` : ""}`;
      $("#wk-ahn", box).onchange = (e) => { w.volk = e.target.value; w.ahnFrei = []; neu(); };
      $("#wk-ahn-name", box)?.addEventListener("input", (e) => (w.ahnName = e.target.value)); $("#wk-ahn-hp", box)?.addEventListener("input", (e) => (w.ahnHp = Number(e.target.value))); $("#wk-ahn-tempo", box)?.addEventListener("input", (e) => (w.ahnTempo = e.target.value));
      $("#wk-erbe", box)?.addEventListener("input", (e) => (w.erbe = e.target.value));
      $$("[data-af]", box).forEach((c) => (c.onchange = () => { const a = c.dataset.af; w.ahnFrei = c.checked ? [...w.ahnFrei, a] : w.ahnFrei.filter((x) => x !== a); if (w.ahnFrei.length > v.frei) w.ahnFrei.shift(); neu(); }));
    },
    klassepf(box, sys, _p, neu) {
      const o = sys.optionen.klasse, k = o[w.klasse], A = (a) => AP.find((x) => x[0] === a)[1];
      box.innerHTML = `<label>Klasse <select id="wk-kl">${opt(o, w.klasse)}</select></label>
        ${k ? `<div class="treffer"><b>${esc(k.name)}</b><p class="klein">Trefferpunkte pro Stufe: ${k.hp} · Schlüsselattribut: ${k.key.map(A).join(" oder ")} · Wahrnehmung: ${k.w === 2 ? "Experte" : "geübt"}<br>Rettungswürfe: Zähigkeit ${k.rw.fort === 2 ? "Experte" : "geübt"}, Reflex ${k.rw.ref === 2 ? "Experte" : "geübt"}, Wille ${k.rw.will === 2 ? "Experte" : "geübt"}${k.zau ? ` · Zauberattribut ${A(k.zau)}` : ""}<br>Geübte Fertigkeiten: ${k.n} + Intelligenz-Mod.${k.fest.length ? `, dazu fest ${k.fest.map((x) => FP.find((y) => y[0] === x)[1]).join(", ")}` : ""}</p></div>
          ${k.key.length > 1 ? `<p>Schlüsselattribut (Steigerung):</p><div class="wk-checks">${k.key.map((a) => `<label><input type="radio" name="wk-key" value="${a}" ${w.klasseBoost === a ? "checked" : ""}> ${A(a)}</label>`).join("")}</div>` : ""}
          <p class="klein">Klassentalent und Klassenmerkmale (Stufe 1) wählst du im Regelwerk; sie kommen in den Schritt „Talente“.</p>` : ""}`;
      $("#wk-kl", box).onchange = (e) => { w.klasse = e.target.value; w.klasseBoost = ""; w.fertigkeiten = []; neu(); };
      $$("[name=wk-key]", box).forEach((r) => (r.onchange = () => { w.klasseBoost = r.value; neu(); }));
    },
    hgpf(box, sys, _p, neu) {
      w.hgBoost ||= [];
      box.innerHTML = `<label>Hintergrund <input id="wk-hg" value="${esc(w.hgName || "")}" placeholder="z. B. Soldat – aus deinem Regelwerk"></label>
        <p>Dein Hintergrund gibt zwei Attributssteigerungen (eine aus zwei genannten Attributen, eine frei). Kreuze genau zwei <b>verschiedene</b> an <small>(${w.hgBoost.length}/2)</small>:</p>
        <div class="wk-checks">${AP.map(([a, n]) => `<label><input type="checkbox" data-hb="${a}" ${w.hgBoost.includes(a) ? "checked" : ""}> ${n}</label>`).join("")}</div>
        <label>Geübte Fertigkeit des Hintergrunds <select id="wk-hgf"><option value="">– wählen –</option>${FP.map(([k, n]) => `<option value="${k}" ${w.hgFertig === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
        <p class="klein">Hintergründe und ihre Werte stehen im Regelwerk; Fertigkeitstalent und Wissensfertigkeit (Lore) kommen in den Schritt „Talente“.</p>`;
      $("#wk-hg", box).oninput = (e) => (w.hgName = e.target.value);
      $("#wk-hgf", box).onchange = (e) => { w.hgFertig = e.target.value; w.fertigkeiten = (w.fertigkeiten || []).filter((x) => x !== w.hgFertig); neu(); };
      $$("[data-hb]", box).forEach((c) => (c.onchange = () => { const a = c.dataset.hb; w.hgBoost = c.checked ? [...w.hgBoost, a] : w.hgBoost.filter((x) => x !== a); if (w.hgBoost.length > 2) w.hgBoost.shift(); neu(); }));
    },
    boosts(box, sys, _p, neu) {
      w.frei4 ||= [];
      box.innerHTML = `<p>Zum Schluss <b>vier freie Attributssteigerungen</b> auf vier <b>verschiedene</b> Attribute <small>(${w.frei4.length}/4)</small>. Jede Steigerung zählt +1 auf den Modifikator.</p>
        <div class="wk-checks">${AP.map(([a, n]) => `<label><input type="checkbox" data-f4="${a}" ${w.frei4.includes(a) ? "checked" : ""}> ${n}</label>`).join("")}</div>${attrTab()}
        <p class="klein">Abstammung, Hintergrund und Klasse sind schon eingerechnet. Auf Stufe 1 gibt es keine Schwächen (Remaster-Regeln).</p>`;
      $$("[data-f4]", box).forEach((c) => (c.onchange = () => { const a = c.dataset.f4; w.frei4 = c.checked ? [...w.frei4, a] : w.frei4.filter((x) => x !== a); if (w.frei4.length > 4) w.frei4.shift(); neu(); }));
    },
    fertigpf(box, sys, _p, neu) {
      const k = sys.optionen.klasse[w.klasse]; w.fertigkeiten ||= [];
      if (!k) { box.innerHTML = `<p class="leer">Wähle zuerst eine Klasse.</p>`; return; }
      const d = sich(), anz = k.n + d.int_mod, fest = new Set([...k.fest, ...(w.hgFertig ? [w.hgFertig] : [])]), gew = w.fertigkeiten.filter((x) => !fest.has(x));
      box.innerHTML = `<p class="klein">Schon geübt: <b>${[...fest].map((x) => FP.find((y) => y[0] === x)[1]).join(", ") || "–"}</b></p>
        <p>Wähle <b>${anz}</b> weitere Fertigkeiten <small>(${gew.length}/${anz}; ${k.n} Klasse + Intelligenz-Mod. ${d.int_mod})</small>:</p>
        <div class="wk-checks">${FP.map(([x, n]) => `<label><input type="checkbox" data-fz="${x}" ${w.fertigkeiten.includes(x) && !fest.has(x) ? "checked" : ""} ${fest.has(x) ? "disabled" : ""}> ${esc(n)}</label>`).join("")}</div>`;
      $$("[data-fz]", box).forEach((c) => (c.onchange = () => { const x = c.dataset.fz; w.fertigkeiten = c.checked ? [...w.fertigkeiten, x] : w.fertigkeiten.filter((y) => y !== x); const g = w.fertigkeiten.filter((y) => !fest.has(y)); if (g.length > anz) w.fertigkeiten = w.fertigkeiten.filter((y) => y !== g[0]); neu(); }));
    },
    talentepf(box) {
      box.innerHTML = `<label>Talente (Abstammung, Klasse, Fertigkeit; Stufe 1) <textarea id="wk-tal" rows="5" placeholder="z. B. Abstammungstalent: …&#10;Klassentalent: …&#10;Fertigkeitstalent: …">${esc(w.talente || "")}</textarea></label>
        <label>Klassen- und Abstammungsmerkmale <textarea id="wk-mer" rows="4">${esc(w.merkmale || "")}</textarea></label>
        <p class="klein">Diese Auswahl steht im Regelwerk. Hier trägst du sie ein; die KI kann später beim Nachschlagen helfen (Analyse in „Regelwerk“).</p>`;
      $("#wk-tal", box).oninput = (e) => (w.talente = e.target.value); $("#wk-mer", box).oninput = (e) => (w.merkmale = e.target.value);
    },
    fertigkeiten(box, sys, _p, neu) {
      const v = sys.optionen.volk[w.volk], k = sys.optionen.klasse[w.klasse], h = sys.optionen.hintergrund[w.hintergrund];
      const fest = new Set([...(v?.fertig || []), ...(h?.fertig || [])]);
      const frei = (v?.freieFertig || 0) + (h?.freieFertig || 0);
      const name = (x) => F5.find((y) => y[0] === x)[1] + ` (${F5.find((y) => y[0] === x)[2].toUpperCase()})`;
      box.innerHTML = `${fest.size ? `<p class="klein">Schon durch Volk und Hintergrund geübt: <b>${[...fest].map((x) => F5.find((y) => y[0] === x)[1]).join(", ")}</b></p>` : ""}
        ${k ? `<p><b>${esc(k.name)}:</b> wähle ${k.n} Fertigkeiten <small>(${w.fertigkeiten.length}/${k.n})</small></p><div class="wk-checks">${k.aus.map((x) => `<label><input type="checkbox" data-kl="${x}" ${w.fertigkeiten.includes(x) ? "checked" : ""} ${fest.has(x) ? "disabled" : ""}> ${esc(name(x))}</label>`).join("")}</div>` : `<p class="leer">Wähle zuerst eine Klasse.</p>`}
        ${frei ? `<p><b>Freie Fertigkeiten</b> (Volk/Hintergrund): wähle ${frei} <small>(${w.freiFertig.length}/${frei})</small></p><div class="wk-checks">${F5.map(([x]) => x).map((x) => `<label><input type="checkbox" data-fr="${x}" ${w.freiFertig.includes(x) ? "checked" : ""} ${fest.has(x) || w.fertigkeiten.includes(x) ? "disabled" : ""}> ${esc(name(x))}</label>`).join("")}</div>` : ""}`;
      $$("[data-kl]", box).forEach((c) => (c.onchange = () => { const x = c.dataset.kl; w.fertigkeiten = c.checked ? [...w.fertigkeiten, x] : w.fertigkeiten.filter((y) => y !== x); if (w.fertigkeiten.length > k.n) w.fertigkeiten.shift(); neu(); }));
      $$("[data-fr]", box).forEach((c) => (c.onchange = () => { const x = c.dataset.fr; w.freiFertig = c.checked ? [...w.freiFertig, x] : w.freiFertig.filter((y) => y !== x); if (w.freiFertig.length > frei) w.freiFertig.shift(); neu(); }));
    },
    beruf(box) {
      box.innerHTML = `<label>Beruf <input id="wk-beruf" value="${esc(w.beruf || "")}" placeholder="z. B. Antiquar, Journalistin, Arzt (Kapitel „Berufe“ im Regelwerk)"></label>
        <label>Alter <input id="wk-alter" type="number" value="${w.alter ?? ""}"></label>
        <p class="klein">Die Berufsliste mit Fertigkeitspunkten steht in deinem Regelwerk. Alters-Abzüge und Fertigkeiten trägst du danach auf dem Bogen ein.</p>`;
      $("#wk-beruf", box).oninput = (e) => (w.beruf = e.target.value); $("#wk-alter", box).oninput = (e) => (w.alter = Number(e.target.value));
    },
    herkunft(box) {
      box.innerHTML = ["spezies:Spezies", "kultur:Kultur", "profession:Profession"].map((x) => { const [k, l] = x.split(":"); return `<label>${l} <input data-h="${k}" value="${esc(w[k] || "")}"></label>`; }).join("") + `<p class="klein">Spezies, Kulturen und Professionen samt Kosten stehen im Regelwerk. Hier trägst du das Ergebnis ein.</p>`;
      $$("[data-h]", box).forEach((i) => (i.oninput = () => (w[i.dataset.h] = i.value)));
    },
    ausruestung(box) {
      box.innerHTML = `<label>Ausrüstung <textarea id="wk-aus" rows="6" placeholder="Waffen, Rüstung, Gegenstände, Geld">${esc(w.ausruestung || "")}</textarea></label>
        <p class="klein">Die Startausrüstung steht in deinem Regelwerk bei der Klasse bzw. dem Beruf.</p><div class="zeile">${kiKnopf("wk-aus-ki", "KI: Vorschlag aus dem Regelwerk")}</div><div id="wk-aus-out" class="klein"></div>`;
      $("#wk-aus", box).oninput = (e) => (w.ausruestung = e.target.value);
      $("#wk-aus-ki", box).onclick = async (e) => {
        if (needKey()) return; const b = e.currentTarget; b.disabled = true; b.textContent = "Sucht im Regelwerk …";
        try {
          const d = sich();
          const text = await ask({ system: systemPrompt(await kontext(`Startausrüstung ${d.klasse || ""} ${w.beruf || ""} Ausrüstung`)), effort: "low", maxTokens: 1200, messages: [{ role: "user", content: `Schlage die Startausrüstung für diesen Charakter vor („${S().name}“), nur aus den Regelauszügen, mit Seitenangabe. Klasse/Beruf: ${d.klasse || w.beruf || "?"}. Konzept: ${w.konzept || "-"}. Kurze Liste, ohne Einleitung. Stehen keine Regeln in den Auszügen, sag das offen.` }] });
          $("#wk-aus-out", box).innerHTML = `<div class="md">${md(text)}</div><button class="mini" id="wk-aus-ok">Übernehmen</button>`;
          $("#wk-aus-ok", box).onclick = () => { w.ausruestung = (w.ausruestung ? w.ausruestung + "\n" : "") + text; render(); };
        } catch (err) { toast(errMsg(err), "fehler"); }
        b.disabled = false; b.textContent = "KI: Vorschlag aus dem Regelwerk";
      };
    },
    geschichte(box) {
      box.innerHTML = `<label>Hintergrundgeschichte <textarea id="wk-gesch" rows="8" placeholder="Herkunft, wichtige Ereignisse, Bindungen, Ziele">${esc(w.geschichte || "")}</textarea></label>
        <div class="zeile">${kiKnopf("wk-gesch-ki", "KI: Entwurf schreiben")}</div>`;
      $("#wk-gesch", box).oninput = (e) => (w.geschichte = e.target.value);
      $("#wk-gesch-ki", box).onclick = async (e) => {
        if (needKey()) return; const b = e.currentTarget; b.disabled = true; b.textContent = "Schreibt …";
        try {
          const d = sich();
          const text = await ask({ system: systemPrompt(memoryContext(3500)), effort: "low", maxTokens: 1500, messages: [{ role: "user", content: `Schreibe eine knappe Hintergrundgeschichte (höchstens 180 Wörter) für diesen Spielercharakter, passend zur Kampagnenwelt. Name: ${w.name || "?"}. ${d.volk ? `Volk: ${d.volk}.` : ""} ${d.klasse || w.beruf || w.profession ? `Klasse/Beruf: ${d.klasse || w.beruf || w.profession}.` : ""} Konzept: ${w.konzept || "-"}. Am Ende zwei Bindungen oder Ziele als Stichpunkte.` }] });
          w.geschichte = (w.geschichte ? w.geschichte + "\n\n" : "") + text; render();
        } catch (err) { toast(errMsg(err), "fehler"); b.disabled = false; b.textContent = "KI: Entwurf schreiben"; }
      };
    },
    pruefen(box, sys, pruef) {
      const d = sich(), z = (k) => d[k] ?? "–";
      const kern = wk.sys === "pf2" ? [["Trefferpunkte", z("lp")], ["Rüstungsklasse (ohne Rüstung)", z("ruestungsklasse")], ["Wahrnehmung", vz(d.wahrnehmung || 0)], ["Bewegung", z("tempo")], ["Klassen-SG", z("klassen_sg")], ...(d.zauber_sg ? [["Zauber-SG", d.zauber_sg], ["Zauberangriff", d.zauber_angriff]] : [])]
        : wk.sys === "dnd5e" ? [["Trefferpunkte", z("lp")], ["Rüstungsklasse", z("ruestungsklasse")], ["Initiative", vz(d.ini || 0)], ["Bewegung", z("bewegung")], ["Übungsbonus", vz(2)], ["Passive Wahrnehmung", z("wahrnehmung_passiv")], ...(d.zauber_sg ? [["Zauber-SG", d.zauber_sg], ["Zauberangriff", d.zauber_angriff]] : [])]
        : sys.stufe === "analyse" ? sys.katalog.abgeleitet.map((x) => [x.name, d[x.k] === "" || d[x.k] === undefined ? "–" : d[x.k]])
        : wk.sys === "coc7" ? [["Trefferpunkte", z("lp")], ["Stabilität", z("stabilitaet")], ["Magiepunkte", z("magiepunkte")], ["Schadensbonus", z("schadensbonus")], ["Statur", z("statur")], ["Bewegung", z("bewegung")], ["Ausweichen", z("ausweichen")]]
        : [["LeP (KO×2, + Spezieswert)", z("lep_grund")], ["Seelenkraft (+ Spezieswert)", z("sk_grund")], ["Zähigkeit (+ Spezieswert)", z("zk_grund")], ["Ausweichen", z("ausweichen")], ["Initiative", z("ini")]];
      box.innerHTML = `<h3>${esc(d.name || "Ohne Namen")}</h3><p class="klein">${esc((sys.stufe === "analyse" ? sys.kategorien.map((k) => (d[k.key] === "__anderes" ? "" : d[k.key])) : [d.volk, d.abstammung, d.klasse, d.hintergrund, d.beruf, d.spezies, d.profession]).filter(Boolean).join(" · "))}</p>
        ${attrTab()}<div class="wk-kern">${kern.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(String(v))}</b></div>`).join("")}</div>
        ${pruef.length ? `<div class="hinweis"><b>Noch offen:</b><ul>${pruef.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : `<p class="ok-text">✓ Alles vollständig.</p>`}
        <div class="zeile">${kiKnopf("wk-check", "KI: Regelcheck mit Seitenangaben")}<button id="wk-anlegen">Charakter anlegen</button></div><div id="wk-check-out"></div>
        ${sys.lizenz ? `<p class="klein">${esc(sys.lizenz)}</p>` : ""}`;
      $("#wk-check", box).onclick = async (e) => {
        if (needKey()) return; const b = e.currentTarget; b.disabled = true; b.textContent = "Prüft …";
        try {
          const text = await ask({ system: systemPrompt(await kontext("Charakter Erschaffung Regeln " + (d.klasse || d.beruf || ""))), effort: "low", maxTokens: 1500, messages: [{ role: "user", content: `Prüfe diesen Charakter nach den Regeln aus den Auszügen („${S().name}“). Nenne nur echte Fehler oder offene Pflichtwahlen, mit Seitenangabe; wenn alles stimmt, sag das in einem Satz.\n${JSON.stringify(d).slice(0, 4000)}` }] });
          $("#wk-check-out", box).innerHTML = `<div class="md">${md(text)}</div>`;
        } catch (err) { toast(errMsg(err), "fehler"); }
        b.disabled = false; b.textContent = "KI: Regelcheck mit Seitenangaben";
      };
      $("#wk-anlegen", box).onclick = () => {
        if (pruef.length && !confirm(`Es ist noch etwas offen:\n– ${pruef.join("\n– ")}\n\nTrotzdem anlegen? Du kannst alles auf dem Bogen ändern.`)) return;
        const c = { id: uid(), system: sys.id, vorlage: sys.vorlage(), data: sich() };
        state.characters.push(c); save(); chOffen = c.id; chSub = "liste"; wk = null;
        toast(`„${c.data.name || "Charakter"}“ ist angelegt.`); viewCharaktere(main);
      };
    },
  };
  render();
}

function sheet(c, relist) {
  const t = c.vorlage || tpl();
  const box = $("#ch-bogen");
  box.className = "karte bogen";
  box.innerHTML = `
    <div class="kopf"><h2>${esc(c.data.name || "Neuer Charakter")}</h2>
      <div><button class="zweit" id="s-druck">Drucken</button><button class="zweit" id="s-json">⬇ JSON</button><button class="zweit" id="s-del">Löschen</button></div></div>
    <div class="klein">${esc(t.system)}</div>${c.system && SYSTEME[c.system]?.lizenz ? `<div class="klein lizenz">${esc(SYSTEME[c.system].lizenz)}</div>` : ""}
    ${t.sections.map((s) => `<fieldset><legend>${esc(s.title)}</legend><div class="felder">${s.fields.map((f) => field(f, c.data[f.key])).join("")}</div></fieldset>`).join("")}
    ${Object.keys(c.data).filter((k) => !t.sections.some((s) => s.fields.some((f) => f.key === k))).length ? `<fieldset><legend>Weitere Angaben</legend><div class="felder">${Object.keys(c.data).filter((k) => !t.sections.some((s) => s.fields.some((f) => f.key === k))).map((k) => field({ key: k, label: k, type: String(c.data[k]).length > 40 ? "textarea" : "text" }, c.data[k])).join("")}</div></fieldset>` : ""}`;
  box.scrollIntoView({ behavior: "smooth" });
  box.addEventListener("input", (e) => {
    const k = e.target.dataset.key; if (!k) return;
    c.data[k] = e.target.type === "number" ? Number(e.target.value) : e.target.value;
    save();
    if (k === "name") { box.querySelector("h2").textContent = c.data.name; relist(); }
  });
  $("#s-del").onclick = () => { if (confirm("Charakter löschen?")) { state.characters = state.characters.filter((x) => x !== c); save(); box.innerHTML = ""; box.className = ""; relist(); } };
  $("#s-json").onclick = () => download(`${(c.data.name || "charakter").replace(/\W+/g, "_")}.json`, JSON.stringify(c, null, 2), "application/json");
  $("#s-druck").onclick = () => { document.body.classList.add("druck-bogen"); window.print(); setTimeout(() => document.body.classList.remove("druck-bogen"), 500); };
}
function field(f, v) {
  const val = esc(v ?? "");
  const wide = f.type === "textarea" ? " breit" : "";
  const input = f.type === "textarea" ? `<textarea data-key="${esc(f.key)}" rows="3">${val}</textarea>` : `<input data-key="${esc(f.key)}" type="${f.type === "number" ? "number" : "text"}" value="${val}">`;
  return `<label class="feld${wide}">${esc(f.label)}${input}</label>`;
}

// ======================================================================
// Ansicht: Würfel & Kampf
// ======================================================================
const rollHistory = [];

const FOE_JSON = `JSON-Array, ein Eintrag pro Gegner (gleiche Gegner einzeln nummeriert, z. B. „Bandit 1", „Bandit 2"): [{"name": string, "iniBonus": Zahl, "lp": Zahl, "rs": string, "werte": "kompakter Statblock in Markdown inkl. Angriffe, Schaden, Besonderheiten, Taktik"}]`;

function foeList(j) {
  return (Array.isArray(j) ? j : j?.gegner || []).filter((g) => g && g.name);
}

/** Fügt Gegner (aus KI-JSON) in den Initiative-Tracker ein, würfelt INI und sortiert. */
function addFoes(foes) {
  const cb = state.combat;
  for (const g of foes) {
    const lp = g.lp === "" || g.lp == null || isNaN(Number(g.lp)) ? "" : Number(g.lp);
    const iniBonus = Number(g.iniBonus) || 0;
    cb.list.push({ name: String(g.name), ini: roll("1d20").total + iniBonus, iniBonus, lp, max: lp, rs: g.rs ?? "", zustand: "", werte: g.werte || "", gegner: true });
  }
  cb.list.sort((a, b) => Number(b.ini) - Number(a.ini));
  cb.turn = 0;
  save();
}

/** Liest Gegner mit Werten aus einem Assistenten-Text und übernimmt die ausgewählten in den Kampf. */
async function chatToCombat(text, btn) {
  if (needKey()) return;
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = "…";
  let foes = [];
  try {
    const j = await askJSON({
      system: systemPrompt(),
      effort: "low",
      prompt: `Lies aus dem folgenden Text alle Gegner bzw. Kampfteilnehmer mit Spielwerten heraus, für einen Initiative-Tracker. ${FOE_JSON}.
Regeln: Übernimm Werte genau aus dem Text, erfinde keine neuen Gegner. Steht eine Anzahl da („3 Wölfe"), erzeuge so viele Einträge. Fehlt ein Wert, schätze ihn passend und vermerke das im Feld "werte" mit „(geschätzt)". Gibt es keine Kampfteilnehmer, antworte mit [].

TEXT:
${text}`,
    });
    foes = foeList(j);
  } catch (e) { toast(errMsg(e), "fehler"); }
  btn.disabled = false; btn.textContent = old;
  if (!foes.length) { toast("Keine Gegner mit Werten in dieser Antwort gefunden.", "warn"); return; }
  dialog(`
    <h3>In den Kampf übernehmen</h3>
    <p class="klein">Initiative wird beim Übernehmen gewürfelt (1W20 + INI-Bonus).</p>
    <div class="foe-auswahl">${foes.map((g, i) => `<label><input type="checkbox" data-i="${i}" checked> <b>${esc(g.name)}</b> <small>LP ${esc(g.lp ?? "–")} · RS ${esc(g.rs ?? "–")} · INI ${Number(g.iniBonus) >= 0 ? "+" : ""}${esc(g.iniBonus ?? 0)}</small></label>`).join("")}</div>`,
    (d) => {
      const chosen = $$("input[data-i]", d).filter((c) => c.checked).map((c) => foes[Number(c.dataset.i)]);
      if (!chosen.length) return;
      addFoes(chosen);
      toast(`${chosen.length} Gegner im Kampf-Tracker.`);
      go("kampf");
    }, "Übernehmen");
}

function viewKampf(main) {
  const cb = state.combat;
  main.innerHTML = `
    <div class="kampf-layout">
      <section class="karte">
        <h2>Würfel</h2>
        <div class="knoepfe">${["1W4", "1W6", "1W8", "1W10", "1W12", "1W20", "1W100", "2W6", "3W6", "3W20", "4W6kh3", "2W20kh1", "2W20kl1"].map((d) => `<button class="wuerfel" data-d="${d}">${d}</button>`).join("")}</div>
        <div class="zeile"><input id="w-ausdruck" placeholder="z. B. 1W20+5 oder 2d8+1d6+3"><button id="w-los">Würfeln</button></div>
        <label class="klein"><input type="checkbox" id="w-verdeckt"> verdeckt (nur für SL)</label>
        <div id="w-ergebnis" class="ergebnis"></div>
        <ol id="w-verlauf" class="wurfverlauf"></ol>
      </section>
      <section class="karte">
        <div class="kopf"><h2>Initiative · Runde <span id="k-runde">${cb.round}</span></h2>
          <div><button id="k-weiter">▶ Nächster Zug</button><button id="k-reset" class="zweit">Neu</button></div></div>
        <div class="zeile kompakt">
          <input id="k-name" placeholder="Name"><input id="k-ini" type="number" placeholder="INI" class="kurz">
          <input id="k-lp" type="number" placeholder="LP" class="kurz"><input id="k-rs" placeholder="RS/AC" class="kurz">
          <label class="klein"><input type="checkbox" id="k-gegner"> Gegner</label><button id="k-add">+</button>
        </div>
        <div class="zeile"><input id="k-gegnerwunsch" placeholder="KI-Gegner: z. B. 5 Banditen und ein Anführer"><button id="k-ki" class="zweit">Gegner erzeugen</button></div>
        <div class="zeile"><button id="k-helden" class="zweit mini">+ Charaktere übernehmen</button><button id="k-sort" class="zweit mini">Sortieren</button><button id="k-iniwurf" class="zweit mini">INI für Gegner würfeln (1W20+INI)</button><button id="k-zeigen" class="zweit mini" title="Reihenfolge, Runde und Zustände – Gegner ohne LP">Initiative zeigen</button></div>
        <table class="tabelle kampf"><thead><tr><th></th><th>Name</th><th>INI</th><th>LP</th><th>RS</th><th>Zustände</th><th></th></tr></thead><tbody id="k-liste"></tbody></table>
        <div id="k-stat" class="md klein"></div>
      </section>
    </div>`;

  const showRoll = (expr) => {
    try {
      const r = roll(expr);
      const hidden = $("#w-verdeckt").checked;
      $("#w-ergebnis").innerHTML = `<div class="summe">${r.total}</div><div>${esc(expr)} → ${describe(r)}${hidden ? " <em>(verdeckt)</em>" : ""}</div>`;
      $("#w-ergebnis").classList.remove("roll"); void $("#w-ergebnis").offsetWidth; $("#w-ergebnis").classList.add("roll");
      rollHistory.unshift(`${hidden ? "" : ""}${expr} = <b>${r.total}</b> <small>${describe(r)}</small>`);
      $("#w-verlauf").innerHTML = rollHistory.slice(0, 15).map((h) => `<li>${h}</li>`).join("");
    } catch (e) { toast(e.message, "fehler"); }
  };
  $$(".wuerfel", main).forEach((b) => (b.onclick = () => showRoll(b.dataset.d)));
  $("#w-los").onclick = () => showRoll($("#w-ausdruck").value);
  $("#w-ausdruck").addEventListener("keydown", (e) => e.key === "Enter" && showRoll($("#w-ausdruck").value));
  $("#w-verlauf").innerHTML = rollHistory.slice(0, 15).map((h) => `<li>${h}</li>`).join("");

  const renderList = () => {
    $("#k-runde").textContent = cb.round;
    $("#k-liste").innerHTML = cb.list.map((x, i) => `
      <tr class="${i === cb.turn ? "dran" : ""} ${x.gegner ? "gegner" : ""} ${x.lp <= 0 && x.lp !== "" ? "tot" : ""}" data-i="${i}">
        <td>${i === cb.turn ? "▶" : ""}</td>
        <td><input data-f="name" value="${esc(x.name)}"></td>
        <td><input data-f="ini" type="number" value="${esc(x.ini)}" class="kurz"></td>
        <td class="lp"><button class="mini" data-act="minus">−</button><input data-f="lp" type="number" value="${esc(x.lp)}" class="kurz"><button class="mini" data-act="plus">+</button><small>/${esc(x.max ?? "")}</small></td>
        <td><input data-f="rs" value="${esc(x.rs ?? "")}" class="kurz"></td>
        <td><input data-f="zustand" value="${esc(x.zustand ?? "")}" placeholder="blutend, liegend …"></td>
        <td><button class="mini" data-act="info" title="Werte">ℹ</button><button class="mini" data-act="del">✕</button></td>
      </tr>`).join("");
    shareInitiativeIfShown(); // Spieleransicht aktuell halten
  };
  renderList();
  $("#k-zeigen").onclick = () => shareScene(initiativeScene(), "Initiative");
  const add = (o) => { cb.list.push({ name: "?", ini: 0, lp: "", max: o.lp, rs: "", zustand: "", ...o }); save(); renderList(); };
  $("#k-add").onclick = () => {
    const lp = $("#k-lp").value === "" ? "" : Number($("#k-lp").value);
    add({ name: $("#k-name").value || "?", ini: Number($("#k-ini").value || 0), lp, max: lp, rs: $("#k-rs").value, gegner: $("#k-gegner").checked });
    $("#k-name").value = ""; $("#k-ini").value = ""; $("#k-lp").value = ""; $("#k-rs").value = ""; $("#k-name").focus();
  };
  $("#k-sort").onclick = () => { cb.list.sort((a, b) => Number(b.ini) - Number(a.ini)); cb.turn = 0; save(); renderList(); };
  $("#k-weiter").onclick = () => {
    if (!cb.list.length) return;
    cb.turn++;
    if (cb.turn >= cb.list.length) { cb.turn = 0; cb.round++; }
    save(); renderList();
  };
  $("#k-reset").onclick = () => { if (confirm("Kampf zurücksetzen?")) { cb.list = []; cb.round = 1; cb.turn = 0; save(); renderList(); } };
  $("#k-helden").onclick = () => {
    for (const c of state.characters) if (!cb.list.some((x) => x.charId === c.id)) {
      const d = c.data;
      const lp = Number(d.lp ?? d.lebenspunkte ?? d.le ?? d.lebensenergie ?? "") || "";
      add({ name: d.name || "Held", ini: Number(d.ini ?? d.initiative ?? 0) || 0, lp, max: lp, rs: d.ruestung ?? d.rs ?? d.ac ?? "", charId: c.id });
    }
  };
  $("#k-iniwurf").onclick = () => { for (const x of cb.list) if (x.gegner) x.ini = roll("1d20").total + Number(x.iniBonus || 0); cb.list.sort((a, b) => Number(b.ini) - Number(a.ini)); cb.turn = 0; save(); renderList(); };
  $("#k-liste").addEventListener("change", (e) => {
    const tr = e.target.closest("tr"); const x = cb.list[Number(tr.dataset.i)]; const f = e.target.dataset.f; if (!f) return;
    x[f] = e.target.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value; save(); renderList();
  });
  $("#k-liste").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const i = Number(b.closest("tr").dataset.i); const x = cb.list[i];
    if (b.dataset.act === "del") { cb.list.splice(i, 1); if (cb.turn >= cb.list.length) cb.turn = 0; }
    if (b.dataset.act === "minus" || b.dataset.act === "plus") {
      const n = Number(prompt(b.dataset.act === "minus" ? "Schaden:" : "Heilung:", "1") || 0);
      x.lp = Number(x.lp || 0) + (b.dataset.act === "minus" ? -n : n);
    }
    if (b.dataset.act === "info") $("#k-stat").innerHTML = md(`**${x.name}**\n\n${x.werte || "Keine Werte hinterlegt."}`);
    save(); renderList();
  });
  $("#k-ki").onclick = async () => {
    if (needKey()) return;
    const wish = $("#k-gegnerwunsch").value || "eine passende Gegnergruppe für die aktuelle Szene";
    const btn = $("#k-ki"); btn.disabled = true; btn.textContent = "…";
    try {
      const hits = await search(wish + " Werte Kampf Gegner Kreatur", { k: 8 });
      const j = await askJSON({
        system: systemPrompt(memoryContext(3000) + "\n\n" + formatExcerpts(hits)),
        effort: "low",
        prompt: `Erzeuge Gegner für den Initiative-Tracker: ${wish}. Gruppe: ${state.characters.length || 4} Charaktere. ${FOE_JSON}. Werte nach dem Regelwerk, wenn Auszüge vorhanden.`,
      });
      addFoes(foeList(j)); renderList();
    } catch (e) { toast(errMsg(e), "fehler"); }
    btn.disabled = false; btn.textContent = "Gegner erzeugen";
  };
}

// ======================================================================
// Ansicht: Sitzungslog
// ======================================================================
function currentSession() {
  return state.campaign.current || (state.log.length ? Math.max(...state.log.map((l) => l.session)) : 1);
}

/** „Was bisher geschah“ aus dem Log einer Sitzung schreiben und speichern. */
async function summarizeSession(session, el) {
  const notes = state.log.filter((l) => l.session === session).map((l) => "- " + l.text).join("\n");
  const text = await streamInto(el, {
    system: systemPrompt(memoryContext(5000)),
    messages: [{ role: "user", content: `Schreibe aus diesen Notizen von ${Camp.sessionLabel(session)} eine Zusammenfassung „Was bisher geschah" zum Vorlesen (stimmungsvoll, max. 200 Wörter), danach Stichpunkte: wichtige Entscheidungen, erhaltene Gegenstände/Belohnungen, offene Fragen.\n\n${notes}` }],
  });
  state.summaries = state.summaries.filter((s) => s.session !== session);
  state.summaries.push({ session, text }); save();
  return text;
}
/** Vorschläge: was sich durch eine Sitzung in der Welt geändert hat. */
async function extractWorld(session) {
  const notes = state.log.filter((l) => l.session === session).map((l) => "- " + l.text).join("\n");
  const j = await askJSON({
    system: systemPrompt(memoryContext(5000)),
    effort: "low",
    prompt: `Extrahiere aus den Notizen von ${Camp.sessionLabel(session)} neue oder veränderte Einträge für die Welt der Kampagne. JSON-Array: [{"type": "nsc"|"ort"|"fraktion"|"faden"|"gegenstand", "name": string, "text": "1-3 Sätze, inkl. was in ${Camp.sessionLabel(session)} passiert ist"}]. Bei bekannten Einträgen denselben Namen verwenden und nur das Neue beschreiben. Erledigte Fäden als „erledigt: …“ melden.\n\n${notes}`,
  });
  return Camp.parseProposals(`<kampagne>${JSON.stringify(Array.isArray(j) ? j : j?.eintraege || [])}</kampagne>`).items;
}
function viewLog(main) {
  let session = currentSession();
  main.innerHTML = `
    <section class="karte">
      <div class="kopf"><h2>Sitzung <input id="l-sitzung" type="number" min="1" value="${session}" class="kurz"></h2>
        <div><button id="l-neu" class="zweit">+ Neue Sitzung</button></div></div>
      <div class="zeile"><input id="l-text" placeholder="Was ist passiert? (Enter speichert) – z. B. Mara hat dem Baron das Siegel gegeben"><button id="l-add">+</button></div>
      <ul id="l-liste" class="logliste"></ul>
    </section>
    <section class="karte">
      <div class="kopf"><h2>Zusammenfassung</h2><div>
        <button id="l-sum">„Was bisher geschah"</button>
        <button id="l-faeden" class="zweit">Fäden & NSCs für die Welt vorschlagen</button></div></div>
      <div id="l-ausgabe" class="md"></div>
      <div id="l-alt"></div>
    </section>`;
  const render = () => {
    session = Number($("#l-sitzung").value) || 1;
    const items = state.log.filter((l) => l.session === session);
    $("#l-liste").innerHTML = items.length
      ? items.map((l) => `<li data-id="${l.id}"><span class="zeit">${new Date(l.ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</span><div class="md">${md(l.text)}</div><button class="mini" data-act="del">✕</button></li>`).join("")
      : '<li class="leer">Noch keine Einträge in dieser Sitzung.</li>';
    const s = state.summaries.find((x) => x.session === session);
    $("#l-alt").innerHTML = s ? `<h3>Gespeicherte Zusammenfassung</h3><div class="md">${md(s.text)}</div>` : "";
  };
  render();
  $("#l-sitzung").onchange = render;
  $("#l-neu").onclick = () => { $("#l-sitzung").value = currentSession() + 1; state.log.push({ id: uid(), session: currentSession() + 1, text: "*Sitzung begonnen*", ts: Date.now() }); save(); render(); };
  const add = () => { const t = $("#l-text").value.trim(); if (!t) return; state.log.push({ id: uid(), session, text: t, ts: Date.now() }); $("#l-text").value = ""; save(); render(); };
  $("#l-add").onclick = add;
  $("#l-text").addEventListener("keydown", (e) => e.key === "Enter" && add());
  $("#l-liste").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; state.log = state.log.filter((l) => l.id !== b.closest("li").dataset.id); save(); render(); });
  const sessionText = () => state.log.filter((l) => l.session === session).map((l) => "- " + l.text).join("\n");
  $("#l-sum").onclick = async () => {
    if (needKey()) return;
    if (!sessionText()) return toast("Keine Einträge für diese Sitzung.", "warn");
    try { await summarizeSession(session, $("#l-ausgabe")); render(); } catch {}
  };
  $("#l-faeden").onclick = async (ev) => {
    if (needKey()) return;
    if (!sessionText()) return toast("Keine Einträge für diese Sitzung.", "warn");
    const btn = ev.currentTarget; btn.disabled = true;
    $("#l-ausgabe").innerHTML = '<p class="denkt">Die KI liest das Log …</p>';
    try {
      const items = await extractWorld(session);
      if (!items.length) $("#l-ausgabe").innerHTML = '<p class="klein">Keine neuen Einträge gefunden.</p>';
      else showProposals($("#l-ausgabe"), items, { session });
    } catch (e) { $("#l-ausgabe").innerHTML = ""; toast(errMsg(e), "fehler"); }
    btn.disabled = false;
  };
}


// ---------- Vorbereitung nach den 8 Schritten des „Lazy Dungeon Master“ (Mike Shea) ----------
const PREP8 = [
  ["start", "Starker Einstieg", "Womit beginnt die Sitzung? Etwas passiert sofort – z. B. ein Überfall, ein Hilferuf, ein Fund."],
  ["szenen", "Mögliche Szenen", "3–5 Stichpunkte, eine pro Zeile – kein fester Ablauf, nur Möglichkeiten."],
  ["geheimnisse", "Geheimnisse & Hinweise", "Bis zu 10, eins pro Zeile. Nicht an Orte gebunden – sie tauchen auf, wo es passt. Am Tisch abhaken."],
  ["orte", "Besondere Orte", "Je Zeile ein Ort mit 2–3 starken Details."],
  ["nscs", "Wichtige NSCs", "Je Zeile: Name – was er will – eine Eigenheit."],
  ["monster", "Gegner", "Was könnte kämpfen? Mit Werten oder Fundstelle im Buch."],
  ["belohnung", "Belohnungen", "Schätze, Gegenstände, Gefallen."],
];
const p8 = (nr) => (state.campaign.prep8 ||= {})[nr] || null;
const p8lines = (t) => String(t || "").split("\n").map((x) => x.replace(/^\s*[-•*\d.)]+\s*/, "").trim()).filter(Boolean);
function prep8Editor(nr) {
  const d = p8(nr) || {};
  const secrets = (d.geheimnisse || []).map((g) => g.t).join("\n");
  return `<details class="k-prep8" ${p8(nr) ? "" : ""}><summary>Vorbereitung in 8 Schritten${p8(nr) ? " · angelegt" : ""}</summary>
    <p class="klein">Schlanke Vorbereitung nach Mike Shea („Return of the Lazy Dungeon Master“): etwa 30 Minuten pro Sitzung, nur was am Tisch wirklich hilft. Alles ist optional.</p>
    <div class="zeile"><button class="zweit mini" data-p8ki="${nr}">Von der KI vorschlagen lassen</button><span class="klein">Füllt leere Felder, nutzt Kampagne, Rückblick und Orakel-Plan.</span></div>
    ${PREP8.map(([k, t, h]) => `<label>${t}<textarea rows="${k === "geheimnisse" ? 6 : k === "start" ? 2 : 3}" data-p8="${nr}:${k}" placeholder="${esc(h)}">${esc(k === "geheimnisse" ? secrets : d[k] || "")}</textarea></label>`).join("")}
  </details>`;
}
function bindPrep8(root, rerender) {
  $$("[data-p8]", root).forEach((ta) => ta.addEventListener("input", () => {
    const [nr, k] = ta.dataset.p8.split(":"); const all = (state.campaign.prep8 ||= {}); const d = (all[nr] ||= {});
    if (k === "geheimnisse") { const old = d.geheimnisse || []; d.geheimnisse = p8lines(ta.value).slice(0, 12).map((t) => ({ t, ok: !!old.find((g) => g.t === t)?.ok })); }
    else d[k] = ta.value;
    save();
  }));
  $$("[data-p8ki]", root).forEach((b) => (b.onclick = async () => {
    if (needKey()) return;
    const nr = Number(b.dataset.p8ki), plan = Camp.oracleOfNr(nr)?.sessions?.find((x) => x.nr === nr), prev = Camp.prevSummary(nr);
    b.disabled = true; b.textContent = "Die KI bereitet vor …";
    try {
      const j = await askJSON({
        system: systemPrompt(memoryContext(6000)),
        prompt: `Bereite ${Camp.sessionLabel(nr)} nach den 8 Schritten des „Lazy Dungeon Master“ vor – knapp, am Tisch nutzbar, passend zu Kampagne und Gruppe.
${prev ? `WAS ZULETZT GESCHAH${prev.adv ? ` (Abenteuer „${prev.adv}“)` : ""}: ${prev.text.slice(0, 1500)}\n` : ""}${plan ? `PLAN AUS DEM ORAKEL: ${JSON.stringify(plan).slice(0, 2500)}\n` : ""}
JSON: {"start": "starker Einstieg, 1–2 Sätze, sofort Handlung", "szenen": ["3–5 mögliche Szenen"], "geheimnisse": ["genau 10 Geheimnisse und Hinweise, je 1 Satz, nicht an Orte gebunden, die die Spieler entdecken können"], "orte": ["2–4 Orte mit je 2–3 starken Details"], "nscs": ["2–4 NSCs: Name – Ziel – Eigenheit"], "monster": ["passende Gegner, mit Werten oder Fundstelle, wenn Regeln vorliegen"], "belohnung": ["2–3 Belohnungen"]}`,
      });
      const all = (state.campaign.prep8 ||= {}); const d = (all[nr] ||= {});
      const txt = (v) => (Array.isArray(v) ? v.join("\n") : String(v || ""));
      for (const [k] of PREP8) {
        if (k === "geheimnisse") { if (!d.geheimnisse?.length) d.geheimnisse = (j.geheimnisse || []).slice(0, 10).map((t) => ({ t: String(t), ok: false })); }
        else if (!String(d[k] || "").trim()) d[k] = txt(j[k]);
      }
      save(); toast(`${Camp.sessionLabel(nr)} vorbereitet.`); rerender(nr);
    } catch (e) { toast(errMsg(e), "fehler"); b.disabled = false; b.textContent = "Von der KI vorschlagen lassen"; }
  }));
}

// ======================================================================
// Ansicht: Live-Modus – der eigentliche Meisterschirm während der Sitzung
// ======================================================================
/** Markdown grob in Vorlesetext verwandeln (ohne Sternchen, Rauten, Listenzeichen). */
const plain = (t) => String(t || "").replace(/^#+\s*/gm, "").replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/^\s*[-*]\s+/gm, "– ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();
/** Text für die laufende bzw. nächste Sitzung zum Vorlesen ablegen. Gibt die Sitzungsnummer zurück. */
function addLiveText(text, nr = state.campaign.current || Camp.nextSession()) {
  const all = (state.campaign.liveTexts ||= {});
  const first = String(text).match(/\*\*([^*]{2,60})\*\*/)?.[1] || String(text).split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "").slice(0, 60) || "Text";
  (all[nr] ||= []).push({ id: uid(), titel: first, text: plain(text) });
  save();
  return nr;
}
/** Werkbank einer Sitzung: Vorlesetexte bearbeiten, ordnen, erzeugen; Ausarbeitung bearbeiten. */
function werkbankHTML(s) {
  const nr = s.nr, texts = state.campaign.liveTexts?.[nr] || [], p = s.prep;
  const ta = (key, val, rows = 3) => `<textarea rows="${rows}" data-pe="${nr}:${key}">${esc(val || "")}</textarea>`;
  return `<div class="werkbank">
    <h3>Vorlesetexte</h3>
    ${p ? `<p class="klein">Aus der Ausarbeitung – hier direkt bearbeitbar.</p>
      <label>Rückblick ${ta("rueckblick", p.rueckblick)}</label>
      ${(p.szenen || []).map((x, i) => `<label>Szene ${i + 1}: ${esc(x.titel)} ${ta("szene:" + i, x.vorlesetext, 4)}</label>`).join("")}
      <label>Schluss ${ta("abschluss", p.abschluss)}</label>` : ""}
    ${texts.map((t, k) => `<div class="wb-text" data-wb="${nr}:${t.id}">
      <div class="zeile"><input data-wb-titel value="${esc(t.titel)}" aria-label="Titel"><button class="mini zweit" data-wb-hoch ${k ? "" : "disabled"} title="Nach oben">↑</button><button class="mini zweit" data-wb-runter ${k < texts.length - 1 ? "" : "disabled"} title="Nach unten">↓</button><button class="mini zweit" data-wb-weg title="Löschen">✕</button></div>
      <textarea rows="4" data-wb-text>${esc(t.text)}</textarea></div>`).join("")}
    <div class="zeile wb-neu"><input data-wb-wunsch="${nr}" placeholder="Neuen Text erzeugen: z. B. „Ankunft im nebligen Hafen“"><button class="zweit" data-wb-gen="${nr}">Erzeugen</button><button class="zweit" data-wb-leer="${nr}">+ Leerer Text</button></div>
    <div class="md" data-wb-ausgabe="${nr}"></div>
  </div>`;
}
function bindWerkbank(root, rerender) {
  const texts = (nr) => ((state.campaign.liveTexts ||= {})[nr] ||= []);
  $$("[data-pe]", root).forEach((t) => t.addEventListener("input", () => {
    const [nr, k, i] = t.dataset.pe.split(":"); const p = Camp.oracleOfNr(Number(nr))?.prep?.[nr]; if (!p) return;
    if (k === "szene") p.szenen[Number(i)].vorlesetext = t.value; else p[k] = t.value;
    save();
  }));
  $$(".wb-text", root).forEach((box) => {
    const [nr, id] = box.dataset.wb.split(":"), list = texts(nr), item = list.find((x) => x.id === id), k = list.indexOf(item);
    $("[data-wb-titel]", box).addEventListener("input", (e) => { item.titel = e.target.value; save(); });
    $("[data-wb-text]", box).addEventListener("input", (e) => { item.text = e.target.value; save(); });
    $("[data-wb-hoch]", box).onclick = () => { list.splice(k - 1, 0, list.splice(k, 1)[0]); save(); rerender(Number(nr)); };
    $("[data-wb-runter]", box).onclick = () => { list.splice(k + 1, 0, list.splice(k, 1)[0]); save(); rerender(Number(nr)); };
    $("[data-wb-weg]", box).onclick = () => { if (!confirm("Diesen Text löschen?")) return; list.splice(k, 1); save(); rerender(Number(nr)); };
  });
  $$("[data-wb-leer]", root).forEach((b) => (b.onclick = () => { const nr = b.dataset.wbLeer; texts(nr).push({ id: uid(), titel: "Neuer Text", text: "" }); save(); rerender(Number(nr)); }));
  $$("[data-wb-gen]", root).forEach((b) => (b.onclick = async () => {
    const nr = b.dataset.wbGen, wish = $(`[data-wb-wunsch="${nr}"]`, root).value.trim();
    if (!wish) return toast("Kurz beschreiben, worum es im Text gehen soll.", "warn");
    if (needKey()) return;
    b.disabled = true;
    try { const t = await genReadText(nr, wish, $(`[data-wb-ausgabe="${nr}"]`, root)); texts(nr).push({ id: uid(), titel: wish.slice(0, 60), text: plain(t) }); save(); rerender(Number(nr)); }
    catch { b.disabled = false; }
  }));
}

let liveTab = "nachschlagen", liveQuery = "", liveAnswer = "", liveAnswerKind = "", liveClosing = 0, liveTimer = null;
const wideLive = () => matchMedia("(min-width: 900px)").matches; // Tablet quer und größer: Vorlesen links, Stöbern rechts
matchMedia("(min-width: 1100px)").addEventListener("change", () => { if (location.hash === "#live") route(); });

/** Vorlesetext erzeugen lassen (für Werkbank und Live-Modus). */
async function genReadText(nr, wish, el) {
  const { system } = await buildSystem({ query: wish, useLib: false, useMem: true });
  return streamInto(el, {
    system, effort: "low", maxTokens: 1500,
    messages: [{ role: "user", content: `Schreibe einen Vorlesetext für ${Camp.sessionLabel(nr)}: ${wish}\nIn der zweiten Person Plural („Ihr …“), 4–8 Sätze, alle Sinne, atmosphärisch, ohne Entscheidungen für die Spieler und ohne Geheimnisse der Spielleitung. Gib NUR den Vorlesetext aus, ohne Überschrift.` }],
  });
}

// ---------- Werkzeuge am Tisch: Schubladen im Live-Modus ----------
const LIVE_TOOLS = [["wuerfel", "Würfel", "kampf"], ["kampf", "Kampf", "schwert"], ["klang", "Klang", "klang"], ["zeigen", "Zeigen", "teilen"], ["spieler", "Charaktere", "person"]];
let liveTool = "", liveRolls = [];
function toolbarHTML() {
  return `<nav class="live-werkzeuge" aria-label="Werkzeuge">${LIVE_TOOLS.map(([k, t, ic]) => `<button class="${liveTool === k ? "an" : ""}" data-tool="${k}" title="${t}">${icon(ic)}<span>${t}</span></button>`).join("")}</nav>`;
}
function openTool(k) {
  liveTool = liveTool === k ? "" : k;
  $$(".live-werkzeuge button").forEach((b) => b.classList.toggle("an", b.dataset.tool === liveTool));
  renderTool();
}
function renderTool() {
  let el = $("#lv-panel");
  if (!liveTool) { el?.remove(); return; }
  if (!el) { el = document.createElement("aside"); el.id = "lv-panel"; el.className = "live-panel"; $("#inhalt").appendChild(el); }
  const t = LIVE_TOOLS.find((x) => x[0] === liveTool);
  el.innerHTML = `<div class="kopf"><h3>${t[1]}</h3><button class="mini zweit" id="lv-panel-zu" aria-label="Schließen">✕</button></div><div class="live-panel-inhalt"></div>`;
  $("#lv-panel-zu").onclick = () => openTool(liveTool);
  ({ wuerfel: toolWuerfel, kampf: toolKampf, klang: toolKlang, zeigen: toolZeigen, spieler: toolSpieler })[liveTool]($(".live-panel-inhalt", el));
}

function toolWuerfel(box) {
  box.innerHTML = `
    <div class="tool-wuerfel">${["1W4", "1W6", "1W8", "1W10", "1W12", "1W20", "1W100", "2W6", "3W6", "2W20"].map((w) => `<button class="zweit" data-w="${w}">${w}</button>`).join("")}</div>
    <div class="zeile"><input id="tw-expr" placeholder="z. B. 2W8+3 oder 4W6k3"><button id="tw-los">Würfeln</button></div>
    <div class="tool-ergebnis">${liveRolls[0] ? `<b>${liveRolls[0].total}</b><span>${esc(liveRolls[0].expr)}: ${liveRolls[0].desc}</span>` : `<span class="klein">Noch nicht gewürfelt.</span>`}</div>
    ${liveRolls.length > 1 ? `<ul class="tool-verlauf">${liveRolls.slice(1, 8).map((r) => `<li><b>${r.total}</b> ${esc(r.expr)}</li>`).join("")}</ul>` : ""}`;
  const wurf = (expr) => { try { const r = roll(expr); liveRolls.unshift({ expr, total: r.total, desc: describe(r) }); liveRolls = liveRolls.slice(0, 20); renderTool(); } catch (e) { toast(errMsg(e), "warn"); } };
  $$("[data-w]", box).forEach((b) => (b.onclick = () => wurf(b.dataset.w)));
  $("#tw-los").onclick = () => $("#tw-expr").value.trim() && wurf($("#tw-expr").value.trim());
  $("#tw-expr").addEventListener("keydown", (e) => e.key === "Enter" && $("#tw-los").click());
}

function toolKampf(box) {
  const cb = state.combat;
  if (!cb.list.length) { box.innerHTML = `<p class="klein">Kein Kampf vorbereitet.</p><a class="knopf" href="#kampf">Kampf vorbereiten</a>`; return; }
  box.innerHTML = `
    <div class="zeile"><b>Runde ${cb.round}</b><button id="tk-weiter">Nächster Zug</button><button class="zweit mini" id="tk-zeigen">Den Spielern zeigen</button></div>
    <ol class="tool-ini">${cb.list.map((x, k) => `<li class="${k === cb.turn ? "dran" : ""} ${x.gegner ? "gegner" : ""}" data-k="${k}">
      <div class="tool-ini-kopf"><span>${esc(x.name)}</span><small>INI ${esc(x.ini ?? "")}</small></div>
      <div class="tool-ini-werte"><button class="mini zweit" data-lp="-1">−</button><b>${esc(x.lp ?? "")}</b>${x.max ? `<small>/${esc(x.max)}</small>` : ""}<button class="mini zweit" data-lp="1">+</button>
        <input data-zustand value="${esc(x.zustand || "")}" placeholder="Zustand"></div></li>`).join("")}</ol>
    <a href="#kampf" class="klein">Kampf bearbeiten →</a>`;
  const changed = () => { save(); shareInitiativeIfShown(); renderTool(); };
  $("#tk-weiter").onclick = () => { cb.turn++; if (cb.turn >= cb.list.length) { cb.turn = 0; cb.round++; } changed(); };
  $("#tk-zeigen").onclick = () => shareScene(initiativeScene(), "Initiative");
  $$(".tool-ini li", box).forEach((li) => {
    const x = cb.list[Number(li.dataset.k)];
    $$("[data-lp]", li).forEach((b) => (b.onclick = () => { x.lp = (Number(x.lp) || 0) + Number(b.dataset.lp); changed(); }));
    $("[data-zustand]", li).addEventListener("change", (e) => { x.zustand = e.target.value; save(); shareInitiativeIfShown(); });
  });
}

function toolKlang(box) {
  const st = Sound.status();
  box.innerHTML = `
    <div class="zeile"><span class="klein">${st.music || st.ambience?.length ? "Läuft gerade." : "Stille."}</span><button class="zweit mini" id="tklang-aus">Ton aus</button></div>
    <h4>Stimmungen</h4><div class="tool-raster">${allScenes().map((sc, i) => `<button class="zweit" data-sz="${i}">${esc(String(sc.name).replace(/^\W+\s*/, ""))}</button>`).join("")}</div>
    <h4>Effekte</h4><div class="tool-raster">${Sound.EFFECTS.map((e) => `<button class="zweit mini" data-fx="${e.id}">${esc(e.name)}</button>`).join("")}</div>
    <a href="#klang" class="klein">Klangkulisse öffnen →</a>`;
  $("#tklang-aus").onclick = () => { Sound.stopAll(); renderTool(); };
  $$("[data-sz]", box).forEach((b) => (b.onclick = async () => { Sound.unlock(); await applyScene(allScenes()[Number(b.dataset.sz)]); renderTool(); }));
  $$("[data-fx]", box).forEach((b) => (b.onclick = () => { Sound.unlock(); Sound.playEffect(b.dataset.fx); }));
}

function toolZeigen(box) {
  const st = Share.status();
  box.innerHTML = `
    <p class="klein">${st.active ? `Spieleransicht läuft – ${st.players || 0} Gerät(e) verbunden.` : "Die Spieleransicht ist noch aus. Sie startet beim ersten „Zeigen“; den Link oder QR-Code für die Spieler gibt es unter „Spieleransicht“."}</p>
    <div class="zeile"><button class="zweit" id="tz-ini">Initiative</button><button class="zweit" id="tz-leer">Bildschirm leeren</button><a class="knopf zweit" href="#teilen">QR-Code</a></div>
    ${state.handouts.length ? `<h4>Handouts</h4><ul class="tool-liste">${state.handouts.map((h, i) => `<li><span>${esc(h.data?.titel || h.data?.kopf || HANDOUT_KINDS[h.kind]?.name || h.kind)}</span><button class="mini" data-ho="${i}">Zeigen</button></li>`).join("")}</ul>` : `<p class="klein">Keine abgelegten Handouts. <a href="#handouts">Handout erstellen</a></p>`}
    <p class="klein">Vorlesetexte zeigst du direkt am Text mit „Den Spielern zeigen“.</p>`;
  $("#tz-ini").onclick = () => shareScene(initiativeScene(), "Initiative");
  $("#tz-leer").onclick = () => shareScene({ kind: "leer" }, "Bildschirm geleert");
  $$("[data-ho]", box).forEach((b) => (b.onclick = async () => {
    const h = state.handouts[Number(b.dataset.ho)], cv = document.createElement("canvas");
    await drawHandout(cv, h.kind, h.data, h.seed);
    shareScene({ kind: "bild", title: h.data?.titel || "", src: cv.toDataURL("image/jpeg", 0.88) }, "Handout");
  }));
}

function toolSpieler(box) {
  if (!state.characters.length) { box.innerHTML = `<p class="klein">Noch keine Charaktere in dieser Kampagne.</p><a class="knopf" href="#charaktere">Charaktere anlegen</a>`; return; }
  box.innerHTML = state.characters.map((ch) => {
    const d = ch.data || {}, vals = Object.entries(d).filter(([k, v]) => k !== "name" && v !== "" && v != null && typeof v !== "object").slice(0, 24);
    return `<details class="live-gruppe"><summary>${esc(d.name || ch.name || "Ohne Namen")}</summary><dl class="tool-werte">${vals.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v).slice(0, 200))}</dd>`).join("")}</dl></details>`;
  }).join("") + `<a href="#charaktere" class="klein">Bögen öffnen →</a>`;
}

function viewLive(main) {
  clearInterval(liveTimer);
  document.querySelector(".seiten-reiter")?.toggleAttribute("hidden", !!state.campaign.current); // läuft die Sitzung, braucht der Tisch den Platz
  if (!state.campaign.current && !livePicked && !liveClosing) return viewLiveAuswahl(main);
  const c = state.campaign;
  const list = Camp.sessions();
  let nr = c.current || c.liveNr || Camp.nextSession();
  if (!c.current && list.length && !list.some((x) => x.nr === nr) && nr !== Camp.nextSession()) nr = Camp.nextSession();
  const running = c.current === nr;
  if (list.some((x) => x.nr === nr) && Camp.activeAdv().id !== Camp.advOf(nr).id) Camp.setActive(Camp.advOf(nr).id); // Vorlesetexte und Suchbereich der KI passen zusammen
  const s = list.find((x) => x.nr === nr) || { nr, titel: "", plan: null, prep: null, log: [] };
  const nextNew = list.some((x) => x.nr === Camp.nextSession()) ? 0 : Camp.nextSession(); // eine neue Sitzung am Ende des aktiven Abenteuers
  const advList = Camp.adventures();
  const optionHTML = (n) => { const x = list.find((y) => y.nr === n); return `<option value="${n}" ${n === nr ? "selected" : ""}>${Camp.sessionLabel(n, { kurz: true })}${x?.titel ? `: ${esc(x.titel)}` : ""}${x?.status === "gespielt" ? " (gespielt)" : ""}</option>`; };
  const sitzungOptionen = advList.length < 2
    ? [...new Set([...list.map((x) => x.nr), ...(nextNew ? [nextNew] : [])])].sort((a, b) => a - b).map(optionHTML).join("")
    : advList.map((a) => `<optgroup label="${esc(a.titel)}">${[...list.filter((x) => x.adv === a.id).map((x) => x.nr), ...(nextNew && a === Camp.activeAdv() ? [nextNew] : [])].map(optionHTML).join("")}</optgroup>`).join("");
  const wide = wideLive();
  if (wide && liveTab === "vorlesen") liveTab = "nachschlagen";
  const TABS = [...(wide ? [] : [["vorlesen", "Vorlesen"]]), ["nachschlagen", "Suchen"], ["kampagne", "Welt"], ["dokumente", "Bücher"]];
  const notes = state.log.filter((l) => l.session === nr && l.text !== "*Sitzung begonnen*");
  main.innerHTML = `
    <div class="live-kopf">
      <div class="live-wahl">
        <select id="lv-kamp" aria-label="Kampagne">${state.campaigns.map((m) => `<option value="${m.id}" ${Camp.isActive(m.id) ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>
        <select id="lv-sitzung" aria-label="Sitzung" ${running ? "disabled" : ""}>${sitzungOptionen}</select>
      </div>
      <div class="live-start-stop">${running ? `<span class="live-uhr" id="lv-uhr"></span><button id="lv-stop" class="live-stop">■ Stop</button>` : `<button id="lv-start" class="or-haupt">▶ Start</button>`}</div>
    </div>
    ${toolbarHTML()}
    ${liveClosing === nr ? `<section class="karte live-abschluss" id="lv-abschluss"></section>` : ""}
    <div class="live-flaeche ${wide ? "breit" : ""}">
      ${wide ? `<section class="live-links"><div id="lv-vorlesen" class="live-inhalt"></div></section>` : ""}
      <section class="live-rechts">
        <nav class="k-reiter live-reiter">${TABS.map(([k, t]) => `<button class="${liveTab === k ? "an" : ""}" data-lt="${k}">${t}</button>`).join("")}</nav>
        <div id="lv-inhalt" class="live-inhalt"></div>
      </section>
    </div>
    <div class="live-notiz">
      <input id="lv-log" placeholder="Notiz zur Sitzung, z. B. „Mara hat dem Baron das Siegel gegeben“ (Enter)">
      ${notes.length ? `<details class="live-notizen"><summary>${notes.length} ${notes.length === 1 ? "Notiz" : "Notizen"} in ${Camp.sessionLabel(nr)} – gespeichert in der Kampagne unter „Sitzungen“</summary><ul>${notes.slice().reverse().map((l) => `<li><span class="zeit">${new Date(l.ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</span> ${esc(l.text)}</li>`).join("")}</ul></details>` : ""}
    </div>`;
  const re = () => viewLive(main);
  $("#lv-kamp").onchange = async (e) => { try { await Camp.switchTo(e.target.value); updateNavCampaign(); liveClosing = 0; re(); } catch (err) { toast(errMsg(err), "fehler"); } };
  $("#lv-sitzung").onchange = (e) => { c.liveNr = Number(e.target.value); Camp.setActive(Camp.advOf(c.liveNr).id); save(); re(); }; // das Abenteuer der Sitzung wird zum aktiven (Suchbereich der KI)
  $$("[data-lt]", main).forEach((b) => (b.onclick = () => { liveTab = b.dataset.lt; re(); }));
  $$("[data-tool]", main).forEach((b) => (b.onclick = () => openTool(b.dataset.tool)));
  renderTool();
  $("#lv-start")?.addEventListener("click", () => { Camp.startSession(nr); c.liveNr = nr; c.liveStart = Date.now(); liveClosing = 0; save(); toast(`${Camp.sessionLabel(nr)} läuft. Gutes Spiel!`); updateNavCampaign(); re(); });
  if (running) {
    const tick = () => { const el = $("#lv-uhr"); if (!el || location.hash !== "#live") return clearInterval(liveTimer); const m = Math.floor((Date.now() - (c.liveStart || c.lastPlayed || Date.now())) / 60000); el.textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`; };
    tick(); liveTimer = setInterval(tick, 30000);
  }
  $("#lv-stop")?.addEventListener("click", () => { Camp.endSession(nr); c.liveNr = nr; liveClosing = nr; save(); updateNavCampaign(); re(); closeSession(nr, re); });
  $("#lv-log").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.value.trim()) return;
    if (!running && liveClosing !== nr) Camp.startSession(nr);
    state.log.push({ id: uid(), session: nr, text: e.target.value.trim(), ts: Date.now() }); save(); re();
    $("#lv-log").focus();
  });
  if (wide) liveVorlesen($("#lv-vorlesen"), nr, s, re);
  ({ vorlesen: liveVorlesen, nachschlagen: liveNachschlagen, kampagne: liveKampagne, dokumente: liveDokumente }[liveTab] || liveNachschlagen)($("#lv-inhalt"), nr, s, re);
}

/** Abschluss nach „Stop“: Zusammenfassung für das nächste Mal und Vorschläge für die Welt. */
async function closeSession(nr, re) {
  const box = $("#lv-abschluss"); if (!box) return;
  const notes = state.log.filter((l) => l.session === nr && l.text !== "*Sitzung begonnen*");
  const head = `<div class="kopf"><h3>${Camp.sessionLabel(nr)} beendet</h3><button class="zweit mini" id="lv-fertig">Schließen</button></div>`;
  const done = () => { liveClosing = 0; state.campaign.liveNr = 0; save(); re(); }; // danach steht die nächste Sitzung bereit
  const bindClose = () => ($("#lv-fertig").onclick = done);
  if (!notes.length || !hasKey()) {
    box.innerHTML = `${head}<p class="klein">${notes.length ? "Ohne KI-Zugang: schreib hier kurz, was passiert ist – das steht beim nächsten Mal oben unter „Vorlesen“." : "Keine Notizen in dieser Sitzung. Schreib hier kurz, was passiert ist – das steht beim nächsten Mal oben unter „Vorlesen“."}</p>
      <textarea id="lv-sum" rows="4">${esc(state.summaries.find((x) => x.session === nr)?.text || "")}</textarea><div class="zeile"><button id="lv-sum-ok">Speichern</button></div>`;
    bindClose();
    $("#lv-sum-ok").onclick = () => { const t = $("#lv-sum").value.trim(); state.summaries = state.summaries.filter((x) => x.session !== nr); if (t) state.summaries.push({ session: nr, text: t }); toast("Für das nächste Mal gespeichert."); done(); };
    return;
  }
  box.innerHTML = `${head}<h4>Was bisher geschah – für das nächste Mal</h4><div class="md" id="lv-sum-text"></div><div id="lv-welt"></div>`;
  bindClose();
  try {
    await summarizeSession(nr, $("#lv-sum-text"));
    if (!$("#lv-welt")) return;
    $("#lv-welt").innerHTML = '<p class="denkt">Die KI prüft, was sich in der Welt geändert hat …</p>';
    const items = await extractWorld(nr);
    if (!$("#lv-welt")) return;
    if (items.length) showProposals($("#lv-welt"), items, { session: nr }); else $("#lv-welt").innerHTML = '<p class="klein">Nichts Neues für die Welt.</p>';
  } catch (e) { toast(errMsg(e), "fehler"); }
}

/** Vorlesen: „Was bisher geschah“, dann alle Texte der Sitzung in Reihenfolge. */
function liveVorlesen(box, nr, s, re) {
  const c = state.campaign, p = s.prep, pp = p8(nr), texts = c.liveTexts?.[nr] || [];
  const read = (t) => `<div class="vorlese"><p>${esc(t).replace(/\n+/g, "</p><p>")}</p><button class="mini zweit" data-zeig="${encodeURIComponent(t)}">Den Spielern zeigen</button></div>`;
  const note = (t) => (t ? `<p class="fuer-dich"><b>Für dich:</b> ${esc(t)}</p>` : "");
  const prev = Camp.prevSummary(nr);
  let html = "";
  if (prev) html += `<h3>Was bisher geschah</h3>${read(plain(prev.text.split(/\n\s*(?:\*\*|#|- )/)[0]))}`;
  else if (p?.rueckblick) html += `<h3>Rückblick</h3>${read(p.rueckblick)}`;
  if (p) {
    (p.szenen || []).forEach((x, i) => {
      html += `<h3>Szene ${i + 1}: ${esc(x.titel)}</h3>${x.vorlesetext ? read(x.vorlesetext) : ""}${note(x.sl_info)}`;
      if (x.dialoge?.length) html += `<ul class="fuer-dich">${x.dialoge.map((d) => `<li><b>${esc(d.name)}:</b> „${esc(String(d.zitat).replace(/^[„"]|[“"]$/g, ""))}“</li>`).join("")}</ul>`;
    });
  } else if (pp?.start || pp?.szenen) {
    if (pp.start) html += `<h3>Einstieg</h3>${read(pp.start)}`;
    if (pp.szenen) html += `<h3>Mögliche Szenen</h3><ul class="fuer-dich">${p8lines(pp.szenen).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  }
  // Auch ohne ausgearbeitete Texte: die Szenen aus dem Plan der Sitzung, abhakbar (bleibt gespeichert)
  if (!p && !pp?.szenen && s.plan?.szenen?.length) {
    const ok = c.szenenOk?.[nr] || [];
    html += `<h3>Geplante Szenen</h3>${s.plan.ziel ? `<p class="fuer-dich"><b>Ziel:</b> ${esc(s.plan.ziel)}</p>` : ""}<ul class="live-szenen">${s.plan.szenen.map((x, i) => `<li><label><input type="checkbox" data-szene="${i}" ${ok.includes(i) ? "checked" : ""}> <span><b>${esc(x.titel)}</b>${x.art ? ` <span class="tag">${esc(x.art)}</span>` : ""}${x.beschreibung ? ` – ${esc(x.beschreibung)}` : ""}</span></label></li>`).join("")}</ul>`;
  }
  if (texts.length) html += `<h3>Vorlesetexte</h3>${texts.map((t) => `<div class="vorlese-titel"><b>${esc(t.titel)}</b></div>${read(t.text)}`).join("")}`;
  if (p?.abschluss) html += `<h3>Schluss</h3>${read(p.abschluss)}`;
  box.innerHTML = html || `<div class="leer live-leer"><p><b>Für diese Sitzung gibt es noch keine Texte zum Vorlesen.</b></p>
    <p>Vorbereiten unter <a href="#start">Kampagnen</a> → Abenteuer – oder hier unter „Suchen“ spontan einen Text erzeugen.</p></div>`;
  $$("[data-zeig]", box).forEach((b) => (b.onclick = () => shareScene({ kind: "text", text: decodeURIComponent(b.dataset.zeig) }, "Vorlesetext")));
  $$("[data-szene]", box).forEach((cb) => (cb.onchange = () => {
    const i = Number(cb.dataset.szene), l = ((c.szenenOk ||= {})[nr] ||= []);
    if (cb.checked) { if (!l.includes(i)) l.push(i); } else c.szenenOk[nr] = l.filter((x) => x !== i);
    save();
  }));
}

/** Nachschlagen: Regeln + Kampagne in einem Feld, dazu „Text zum Vorlesen erzeugen“ und „Ich hänge fest“. */
function liveNachschlagen(box, nr, s, re) {
  box.innerHTML = `
    <div class="live-suche"><input id="lv-q" type="search" placeholder="Regel, Begriff oder Wunsch – z. B. Ringen, Mira, „die Taverne am Hafen“" value="${esc(liveQuery)}" autocomplete="off"></div>
    <div class="zeile live-ki-knoepfe"><button id="lv-text" class="zweit">Text zum Vorlesen erzeugen</button><button id="lv-fest" class="zweit">Ich hänge fest</button><button id="lv-frage" class="zweit">KI fragen</button></div>
    <div id="lv-antwort" class="live-antwort">${liveAnswer ? `<div class="md">${md(liveAnswer)}</div>` : ""}</div>
    <div id="lv-treffer"></div>`;
  const answerButtons = () => {
    if (!liveAnswer) return;
    $("#lv-antwort").insertAdjacentHTML("beforeend", `<div class="zeile">${liveAnswerKind === "text" ? `<button class="mini" id="lv-uebernehmen">In die Vorlesetexte</button>` : ""}<button class="mini zweit" id="lv-zeig">Den Spielern zeigen</button></div>`);
    $("#lv-uebernehmen")?.addEventListener("click", () => { addLiveText(liveAnswer, nr); toast("In die Vorlesetexte übernommen."); liveAnswer = ""; re(); });
    $("#lv-zeig").onclick = () => shareScene({ kind: "text", text: plain(liveAnswer) }, "Text");
  };
  answerButtons();
  let timer;
  const find = async () => {
    const q = $("#lv-q").value.trim(); liveQuery = q;
    if (q.length < 2) { $("#lv-treffer").innerHTML = state.docs.length ? "" : `<p class="klein">Noch kein Regelwerk geladen – unter <a href="#bibliothek">Nachschlagen</a> eins hinzufügen.</p>`; return; }
    const ql = q.toLowerCase();
    const camp = campaignFacts().filter((f) => (f.titel + " " + f.text).toLowerCase().includes(ql)).slice(0, 6);
    const rules = scopeDocs().length ? await scopedSearch(q, { k: 6 }) : [];
    if ($("#lv-q")?.value.trim() !== q) return;
    $("#lv-treffer").innerHTML = `
      ${camp.length ? `<h4>Aus der Kampagne</h4>${camp.map((f) => `<div class="treffer"><b>${esc(f.titel)}</b> <span class="tag">${esc(f.art)}</span><p>${highlight(esc(f.text.slice(0, 500)), q)}</p></div>`).join("")}` : ""}
      ${rules.length ? `<h4>Aus den Regeln</h4>${rules.map((h) => `<div class="treffer"><button class="quelle quelle-link" data-doc="${h.doc}" data-seite="${h.page}" title="Im Dokumenten-Leser öffnen">${esc(h.docName)} S. ${h.page} ↗</button><p>${highlight(esc(h.text.slice(0, 700)), q)}${h.text.length > 700 ? " …" : ""}</p></div>`).join("")}` : ""}
      ${!camp.length && !rules.length ? `<p class="klein">Nichts gefunden – anders formulieren oder die KI fragen.</p>` : ""}`;
  };
  $("#lv-treffer").addEventListener("click", (e) => { const b = e.target.closest(".quelle-link"); if (b) { liveDoc = b.dataset.doc; livePage = Number(b.dataset.seite); liveTab = "dokumente"; re(); } });
  $("#lv-q").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(find, 250); });
  $("#lv-q").addEventListener("keydown", (e) => e.key === "Enter" && find());
  find();
  const run = async (btn, kind, fn) => {
    if (needKey()) return;
    btn.disabled = true; $("#lv-antwort").innerHTML = '<div class="md"></div>';
    try { liveAnswer = await fn($("#lv-antwort .md")); liveAnswerKind = kind; answerButtons(); } catch {}
    btn.disabled = false;
  };
  const ctx = () => {
    const recent = state.log.filter((l) => l.session === nr).slice(-6).map((l) => "- " + l.text).join("\n");
    const offen = (p8(nr)?.geheimnisse || []).filter((g) => !g.ok).map((g) => "- " + g.t).join("\n");
    return `Die Spielleitung leitet gerade live (${Camp.sessionLabel(nr)}). Antworte kurz und sofort nutzbar, Regeln mit Quelle.${recent ? `\nZULETZT PASSIERT:\n${recent}` : ""}${offen ? `\nNOCH NICHT AUFGEDECKT (nur SL):\n${offen}` : ""}`;
  };
  $("#lv-text").onclick = (e) => {
    const wish = $("#lv-q").value.trim();
    if (!wish) return toast("Oben kurz beschreiben, was vorgelesen werden soll – z. B. „Ankunft in der Taverne“.", "warn");
    run(e.currentTarget, "text", (el) => genReadText(nr, wish, el));
  };
  $("#lv-fest").onclick = (e) => run(e.currentTarget, "hilfe", async (el) => {
    const { system } = await buildSystem({ query: $("#lv-q").value, useLib: false, useMem: true, extra: ctx() });
    return streamInto(el, { system, effort: "low", maxTokens: 1500, messages: [{ role: "user", content: `Ich hänge fest${$("#lv-q").value.trim() ? ` (Lage: ${$("#lv-q").value.trim()})` : ""}. Gib mir drei Wege, wie es jetzt weitergeht (je 1–2 Sätze, einer bringt ein offenes Geheimnis oder einen Faden ins Spiel), einen Satz zum Vorlesen und einen Namen für eine spontane Figur.` }] });
  });
  $("#lv-frage").onclick = (e) => {
    const q = $("#lv-q").value.trim();
    if (!q) return toast("Oben eine Frage eingeben.", "warn");
    run(e.currentTarget, "frage", async (el) => { const { system } = await buildSystem({ query: q, useLib: true, useMem: true, extra: ctx() }); return streamInto(el, { system, effort: "low", maxTokens: 2000, messages: [{ role: "user", content: q }] }); });
  };
}

/** Alles Erarbeitete der Kampagne als durchsuchbare Liste. */
/** Alles, was die Kampagne weiß. `alle`: auch Einträge, die nur in anderen Abenteuern gelten (Blick der Spielleitung statt Wissen der KI). */
function campaignFacts({ alle = false } = {}) {
  const c = state.campaign, out = [];
  if (c.pitch) out.push({ art: "Prämisse", titel: "Worum es geht", text: c.pitch });
  const multi = Camp.adventures().length > 1;
  for (const adv of Camp.adventures()) {
    const b = adv.oracle?.bible; if (!b) continue;
    if (b.geheimnis) out.push({ art: "nur SL", titel: multi ? `Geheimnis – ${adv.titel}` : "Das Geheimnis der Kampagne", text: b.geheimnis, adv: adv.id });
    if (b.gegenspieler) out.push({ art: "Gegenspieler", adv: adv.id, titel: b.gegenspieler.name || "Gegenspieler", text: `Ziel: ${b.gegenspieler.ziel || ""}. Plan: ${b.gegenspieler.plan || ""}${(b.gegenspieler.zeitleiste || []).length ? "\nZeitleiste: " + b.gegenspieler.zeitleiste.map((t) => `${t.wann}: ${t.ereignis}`).join("; ") : ""}` });
    if (b.finale) out.push({ art: "nur SL", titel: multi ? `Finale – ${adv.titel}` : "Finale", text: b.finale, adv: adv.id });
  }
  for (const e of alle ? c.entities : Camp.visibleEntities()) out.push({ art: ENTITY_TYPES[e.type] || e.type, titel: e.name, text: e.text, typ: e.type, adv: e.adv || "" });
  for (const [nr, d] of Object.entries(c.prep8 || {})) {
    for (const [k, t] of PREP8) if (k !== "geheimnisse" && String(d[k] || "").trim()) out.push({ art: `${Camp.sessionLabel(Number(nr))}`, titel: t, text: d[k], adv: Camp.advOf(Number(nr)).id });
    if (d.geheimnisse?.length) out.push({ art: `${Camp.sessionLabel(Number(nr))}`, titel: "Geheimnisse & Hinweise", adv: Camp.advOf(Number(nr)).id, text: d.geheimnisse.map((g) => (g.ok ? "✓ " : "– ") + g.t).join("\n") });
  }
  for (const s of Camp.allOracles().flatMap((o) => o.sessions || [])) out.push({ art: `${Camp.sessionLabel(s.nr)}`, adv: Camp.advOf(s.nr).id, titel: `Plan: ${s.titel}`, text: `${s.ziel || ""}\n${(s.szenen || []).map((x) => `– ${x.titel}: ${x.beschreibung || ""}`).join("\n")}${(s.begegnungen || []).length ? "\nBegegnungen: " + s.begegnungen.map((x) => `${x.anzahl || 1}× ${x.name}`).join(", ") : ""}` });
  for (const x of state.summaries) out.push({ art: `${Camp.sessionLabel(x.session)}`, adv: Camp.advOf(x.session).id, titel: "Was geschah", text: x.text });
  if (c.notes) out.push({ art: "Notizen", titel: "Deine Notizen", text: c.notes });
  return out;
}

// Stöbern am Tisch: Kategorien als Schalter, wahlweise für die ganze Kampagne oder ein einzelnes Abenteuer
let stoeberScope = "", stoeberKat = "alle", stoeberQ = "";
const STOEBER_KAT = [["alle", "Alles"], ["nsc", "NSCs"], ["ort", "Orte"], ["fraktion", "Fraktionen"], ["faden", "Fäden"], ["gegenstand", "Gegenstände"], ["geheim", "Geheimnisse"], ["plan", "Plan & Verlauf"], ["notiz", "Notizen"]];
const katOf = (f) => (["nsc", "ort", "fraktion", "faden", "gegenstand"].includes(f.typ) ? f.typ : f.art === "nur SL" || f.art === "Gegenspieler" || f.art === "Prämisse" ? "geheim" : f.typ === "notiz" || f.art === "Notizen" ? "notiz" : "plan");
function liveKampagne(box, nr, s, re) {
  const c = state.campaign, pp = p8(nr), advs = Camp.adventures();
  if (stoeberScope && !Camp.advById(stoeberScope)) stoeberScope = "";
  const facts = campaignFacts({ alle: !stoeberScope }).filter((f) => !stoeberScope || !f.adv || f.adv === stoeberScope);
  const count = (k) => facts.filter((f) => k === "alle" || katOf(f) === k).length;
  const showGeheim = (stoeberKat === "alle" || stoeberKat === "geheim") && pp?.geheimnisse?.length;
  const items = facts.filter((f) => stoeberKat === "alle" || katOf(f) === stoeberKat);
  box.innerHTML = `
    <div class="stoeber-kopf">
      ${advs.length > 1 ? `<select id="st-scope" aria-label="Bereich"><option value="">Ganze Kampagne</option>${advs.map((a) => `<option value="${a.id}" ${a.id === stoeberScope ? "selected" : ""}>${esc(a.titel)}</option>`).join("")}</select>` : ""}
      <input id="lv-filter" type="search" placeholder="Filtern, z. B. Mira" value="${esc(stoeberQ)}" autocomplete="off">
    </div>
    <div class="stoeber-chips" role="group" aria-label="Kategorie">${STOEBER_KAT.filter(([k]) => k === "alle" || count(k) || (k === "geheim" && showGeheim)).map(([k, t]) => `<button class="chip ${stoeberKat === k ? "an" : ""}" data-kat="${k}">${t}${k === "alle" ? "" : ` <small>${count(k)}</small>`}</button>`).join("")}</div>
    ${showGeheim ? `<section class="live-geheim-box"><div class="kopf"><h3>Geheimnisse &amp; Hinweise – ${Camp.sessionLabel(nr)}</h3><small class="klein">${pp.geheimnisse.filter((g) => g.ok).length}/${pp.geheimnisse.length} aufgedeckt</small></div>
      <ul class="live-geheim">${pp.geheimnisse.map((g, k) => `<li><label><input type="checkbox" data-geheim="${k}" ${g.ok ? "checked" : ""}> <span>${esc(g.t)}</span></label></li>`).join("")}</ul></section>` : ""}
    <div class="stoeber-liste">${items.length
      ? items.map((f) => `<details class="live-fakt" data-such="${esc((f.titel + " " + f.text + " " + f.art).toLowerCase())}"><summary><b>${esc(f.titel)}</b> <span class="tag">${esc(f.art)}</span></summary><div class="md">${md(f.text)}</div></details>`).join("")
      : `<p class="leer">${facts.length ? "Nichts in dieser Kategorie." : `Noch nichts erarbeitet. Die Kampagne füllt sich über das <a href="#orakel">Orakel</a>, <a href="#assistent">KI fragen</a> oder <a href="#start">Kampagnen</a> → Welt.`}</p>`}</div>`;
  $$("[data-geheim]", box).forEach((cbx) => (cbx.onchange = () => {
    const g = pp.geheimnisse[Number(cbx.dataset.geheim)]; g.ok = cbx.checked;
    if (g.ok) { if (c.current !== nr) Camp.startSession(nr); state.log.push({ id: uid(), session: nr, text: `Aufgedeckt: ${g.t}`, ts: Date.now() }); }
    save(); re();
  }));
  $$("[data-kat]", box).forEach((b) => (b.onclick = () => { stoeberKat = b.dataset.kat; re(); }));
  $("#st-scope")?.addEventListener("change", (e) => { stoeberScope = e.target.value; re(); });
  const filter = () => {
    const q = $("#lv-filter").value.trim().toLowerCase(); stoeberQ = $("#lv-filter").value;
    $$(".live-fakt", box).forEach((d) => { d.hidden = !!q && !d.dataset.such.includes(q); if (q && !d.hidden) d.open = true; });
  };
  $("#lv-filter").addEventListener("input", filter);
  if (stoeberQ) filter();
}

// Dokumenten-Leser: die Bücher der Kampagne neben dem Spiel lesen, ohne Suche
let liveDoc = "", livePage = 1, liveDocQ = "";
const pagesCache = new Map(); // docId → Map(Seite → Text)
async function pagesOf(id) {
  if (!pagesCache.has(id)) {
    const m = new Map();
    for (const c of await docText(id)) m.set(c.page, (m.get(c.page) ? m.get(c.page) + "\n\n" : "") + c.text);
    pagesCache.set(id, m);
  }
  return pagesCache.get(id);
}
async function liveDokumente(box, nr, s, re) {
  const docs = scopeDocs();
  if (!docs.length) { box.innerHTML = `<p class="leer">Noch keine Bücher für diese Kampagne. Unter <a href="#start">Kampagnen</a> → Dokumente oder in der <a href="#bibliothek">Bibliothek</a> hinzufügen.</p>`; return; }
  if (!docs.some((d) => d.id === liveDoc)) { liveDoc = docs[0].id; livePage = 1; }
  const doc = docs.find((d) => d.id === liveDoc), pages = await pagesOf(liveDoc);
  const max = Math.max(doc.pages || 0, ...pages.keys(), 1);
  livePage = Math.min(Math.max(1, Number(livePage) || 1), max);
  const text = pages.get(livePage);
  box.innerHTML = `
    <div class="dk-leiste">
      <select id="dk-doc" aria-label="Dokument">${docs.map((d) => `<option value="${d.id}" ${d.id === liveDoc ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
      <div class="dk-blaettern"><button class="zweit mini" id="dk-zurueck" ${livePage <= 1 ? "disabled" : ""} aria-label="Vorige Seite">‹</button>
        <label>Seite <input id="dk-nr" type="number" min="1" max="${max}" value="${livePage}"> von ${max}</label>
        <button class="zweit mini" id="dk-vor" ${livePage >= max ? "disabled" : ""} aria-label="Nächste Seite">›</button></div>
    </div>
    <div class="live-suche"><input id="dk-q" type="search" placeholder="In diesem Buch suchen" value="${esc(liveDocQ)}" autocomplete="off"></div>
    <div id="dk-treffer"></div>
    <article class="dk-seite">${text ? `<div class="dk-text">${esc(text)}</div>` : `<p class="leer">${doc.scan?.pending?.length ? "Diese Seite ist noch nicht gelesen (eingescanntes Buch)." : "Auf dieser Seite steht kein Text."}</p>`}</article>`;
  const goPage = (n) => { livePage = n; re(); };
  $("#dk-doc").onchange = (e) => { liveDoc = e.target.value; livePage = 1; liveDocQ = ""; re(); };
  $("#dk-zurueck").onclick = () => goPage(livePage - 1);
  $("#dk-vor").onclick = () => goPage(livePage + 1);
  $("#dk-nr").onchange = (e) => goPage(Number(e.target.value));
  let timer;
  const find = async () => {
    const q = $("#dk-q").value.trim(); liveDocQ = $("#dk-q").value;
    if (q.length < 2) { $("#dk-treffer").innerHTML = ""; return; }
    const hits = await search(q, { k: 8, docIds: [liveDoc] });
    if ($("#dk-q")?.value.trim() !== q) return;
    $("#dk-treffer").innerHTML = hits.length
      ? `<div class="dk-treffer">${hits.map((h) => `<button class="treffer-zeile" data-seite="${h.page}"><b>S. ${h.page}</b> ${highlight(esc(h.text.slice(0, 140)), q)} …</button>`).join("")}</div>`
      : `<p class="klein">Nichts gefunden.</p>`;
  };
  $("#dk-treffer").addEventListener("click", (e) => { const b = e.target.closest("[data-seite]"); if (b) goPage(Number(b.dataset.seite)); });
  $("#dk-q").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(find, 250); });
  if (liveDocQ) find();
}

// ======================================================================
// Ansicht: Recherche – online suchen (KI mit Websuche oder direkt bei Suchmaschinen und Regelseiten)
// ======================================================================
const SYSTEMS = {
  alle: { name: "Allgemein", q: "", sites: [], links: [] },
  dnd5e: { name: "D&D 5e", q: "D&D 5e", sites: ["dndbeyond.com", "open5e.com", "roll20.net"], links: [["D&D Beyond – freie Grundregeln (SRD)", "https://www.dndbeyond.com/srd"], ["Open5e – SRD durchsuchbar", "https://open5e.com"]] },
  pf2: { name: "Pathfinder 2e", q: "Pathfinder 2e", sites: ["2e.aonprd.com", "paizo.com"], links: [["Archives of Nethys – offizielle Regeldatenbank", "https://2e.aonprd.com"], ["Paizo", "https://paizo.com"]] },
  dsa: { name: "Das Schwarze Auge", q: "DSA 5", sites: ["ulisses-regelwiki.de", "de.wiki-aventurica.de"], links: [["Ulisses Regel-Wiki – offizielle DSA-Regeln", "https://ulisses-regelwiki.de"], ["Wiki Aventurica – Spielwelt", "https://de.wiki-aventurica.de"]] },
  coc: { name: "Call of Cthulhu", q: "Call of Cthulhu 7. Edition", sites: ["chaosium.com", "pegasus.de"], links: [["Chaosium (Verlag)", "https://www.chaosium.com"], ["Pegasus Spiele (deutsche Ausgabe)", "https://www.pegasus.de"]] },
  shadowrun: { name: "Shadowrun", q: "Shadowrun 6", sites: ["pegasus.de", "shadowhelix.de"], links: [["Pegasus Spiele (deutsche Ausgabe)", "https://www.pegasus.de"], ["Shadowhelix – Fan-Wiki", "https://shadowhelix.de"]] },
  savage: { name: "Savage Worlds", q: "Savage Worlds", sites: ["peginc.com"], links: [["Pinnacle Entertainment (Verlag)", "https://peginc.com"]] },
};
const guessSystem = () => {
  const t = `${state.campaign.tone} ${state.campaign.pitch} ${state.docs.map((d) => d.name).join(" ")}`;
  return /pathfinder/i.test(t) ? "pf2" : /\bDSA\b|schwarze auge|aventuri/i.test(t) ? "dsa" : /cthulhu/i.test(t) ? "coc" : /shadowrun/i.test(t) ? "shadowrun" : /savage/i.test(t) ? "savage" : /5e|D&D|dnd|dungeons/i.test(t) ? "dnd5e" : "alle";
};
const ENGINES = [
  ["Google", (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`],
  ["DuckDuckGo", (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`],
  ["Reddit", (q) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}`],
  ["YouTube", (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`],
  ["Wikipedia", (q) => `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`],
  ["Bilder (Inspiration)", (q) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`],
  ["DriveThruRPG (kaufen)", (q) => `https://www.google.com/search?q=${encodeURIComponent(q + " site:drivethrurpg.com")}`],
];
let lastResearch = null; // letztes KI-Ergebnis, bleibt beim Hin- und Herwechseln erhalten

function viewRecherche(main) {
  let sys = state.settings.researchSystem || guessSystem();
  main.innerHTML = `
    <section class="karte">
      <h2>Recherche</h2>
      <p class="klein">Regeln, Kreaturen, Zauber, Abenteuer, Hintergrundwissen – online gefunden. Was du schon in der <a href="#bibliothek">Bibliothek</a> hast, durchsucht der Assistent ohnehin.</p>
      <div class="zeile"><input id="r-q" placeholder="z. B. Ringkampf Regeln, Ignifaxius, Stabilitätsverlust, Mimik Werte" value="${esc(lastResearch?.q || "")}">
        <select id="r-sys" aria-label="Regelsystem">${Object.entries(SYSTEMS).map(([k, v]) => `<option value="${k}" ${k === sys ? "selected" : ""}>${v.name}</option>`).join("")}</select></div>
      <div class="zeile"><button id="r-ki" class="or-haupt">KI recherchiert</button>
        <span class="klein">${usesClaude() ? "Claude sucht im Netz, liest nach und fasst mit Quellen zusammen (je Suche ca. 0,01 $ plus Antwort)." : "Braucht Claude als KI-Anbieter – die Direktsuche unten geht immer."}</span></div>
      <div id="r-erg"></div>
    </section>
    <div id="r-frei"></div>
    <section class="karte">
      <h3>Direkt suchen <small class="klein">– öffnet einen neuen Tab, kostenlos</small></h3>
      <div id="r-links" class="r-links"></div>
    </section>
    `;
  const freiZeigen = () => { $("#r-frei").innerHTML = freieQuellenKarte(sys, { waehlbar: false }); freieQuellenBinden($("#r-frei"), freiZeigen); };
  freiZeigen();
  const q = () => $("#r-q").value.trim();
  const full = () => [q(), SYSTEMS[sys].q].filter(Boolean).join(" ");
  const links = () => {
    const s = SYSTEMS[sys];
    const all = [...ENGINES.map(([n, f]) => [n, f(full())]),
      ...(s.sites.length ? [[`Nur ${s.name}-Seiten`, `https://www.google.com/search?q=${encodeURIComponent(q() + " " + s.sites.map((x) => "site:" + x).join(" OR "))}`]] : [])];
    $("#r-links").innerHTML = q()
      ? all.map(([n, u]) => `<a class="knopf zweit" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join("")
      : '<p class="klein">Suchbegriff oben eingeben – dann erscheinen hier die Knöpfe.</p>';
  };
  links();
  $("#r-q").addEventListener("input", links);
  $("#r-q").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#r-ki").click(); });
  $("#r-sys").onchange = (e) => { sys = e.target.value; state.settings.researchSystem = sys; save(); links(); freiZeigen(); };

  const show = (r) => {
    $("#r-erg").innerHTML = `
      <div class="r-ergebnis">
        <div class="md">${md(r.text)}</div>
        ${r.sources.length ? `<h4>Quellen</h4><ol class="r-quellenliste">${r.sources.slice(0, 12).map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a> <small>${esc(new URL(x.url).hostname.replace(/^www\./, ""))}${x.cited ? " · zitiert" : ""}</small> <button class="mini zweit" data-lade="${esc(x.url)}" title="Seite oder PDF in die Bibliothek laden – klappt nur, wenn die Seite das zulässt">In die Bibliothek</button></li>`).join("")}</ol>` : ""}
        <div class="v-platz"></div>
        <div class="zeile"><button class="mini" id="r-notiz">In die Notizen der Kampagne</button><button class="mini" id="r-kopie">⧉ Kopieren</button>
          <span class="klein">${r.searches} ${r.searches === 1 ? "Suche" : "Suchen"}</span></div>
      </div>`;
    if (r.items?.length) showProposals($(".v-platz", main), r.items, { st: r.pstate, store: (v) => (r.pstate = v) });
    const asText = () => `${r.text}\n\nQuellen:\n${r.sources.slice(0, 12).map((x) => `- ${x.title}: ${x.url}`).join("\n")}`;
    $("#r-erg").querySelectorAll("[data-lade]").forEach((b) => (b.onclick = async () => {
      b.disabled = true; const alt = b.textContent; b.textContent = "Lädt …";
      try { const x = await ladeAdresse(b.dataset.lade, /abenteuer|adventure|module|gamebook/i.test(r.q) ? "gamebook" : "regelwerk"); toast(`In der Bibliothek: ${x.pages} Seiten.`); b.textContent = "✓ geladen"; freiZeigen(); }
      catch (err) { b.disabled = false; b.textContent = alt; toast(errMsg(err), "fehler"); }
    }));
    $("#r-notiz").onclick = () => { const c = state.campaign; c.notes = `${c.notes ? c.notes + "\n\n" : ""}${r.q}\n${asText()}`; save(); toast(`In die Notizen von „${c.name}“ übernommen.`); };
    $("#r-kopie").onclick = () => { navigator.clipboard.writeText(asText()); toast("Kopiert."); };
  };
  if (lastResearch) show(lastResearch);

  $("#r-ki").onclick = async (ev) => {
    if (!q()) return toast("Bitte erst einen Suchbegriff eingeben.", "warn");
    if (needKey()) return;
    const btn = ev.currentTarget; btn.disabled = true; btn.innerHTML = '<span class="or-kugel"></span> Sucht im Netz …';
    $("#r-erg").innerHTML = '<div class="r-ergebnis"><div class="md"><p class="denkt">Sucht und liest …</p></div></div>';
    const out = $("#r-erg .md");
    let live = "";
    try {
      const r = await research({
        system: systemPrompt(memoryContext(3000) + "\n\n" + PROPOSE),
        prompt: `Recherchiere online für die Spielleitung: ${q()}${sys !== "alle" ? `\nRegelsystem: ${SYSTEMS[sys].name}` : ""}
- Bevorzuge offizielle Quellen (Verlage, SRD, offizielle Regel-Wikis). Kennzeichne Inoffizielles (Foren, Homebrew, Fan-Wikis) als solches und weise auf Widersprüche oder Editionsunterschiede hin.
- Antworte knapp und am Spieltisch verwendbar: Regeltext in eigenen Worten, Werte, Schwierigkeiten, Seitenangaben, wenn die Quelle sie nennt.
- Verlinke keine Raubkopien oder illegalen Downloads.`,
        onText: (t) => { live += t; out.innerHTML = md(hideBlock(live)); },
      });
      const { clean, items } = Camp.parseProposals(r.text);
      lastResearch = { ...r, text: clean, items, pstate: null, q: q() };
      if (location.hash === "#recherche") show(lastResearch); else toast("Recherche fertig – Ergebnis unter „Recherche“.");
    } catch (e) { $("#r-erg").innerHTML = `<p class="fehler">${esc(errMsg(e))}</p>`; }
    if (document.body.contains(btn)) { btn.disabled = false; btn.textContent = "KI recherchiert"; }
  };
}

// ======================================================================
// Ansicht: Übersetzen
// ======================================================================
let translateAbort = null;
function viewUebersetzen(main) {
  main.innerHTML = `
    <section class="karte">
      <h2>Übersetzen</h2>
      <div class="zeile">
        <label>Zielsprache <select id="u-ziel">${["Deutsch", "Englisch", "Französisch", "Spanisch", "Italienisch", "Polnisch", "Niederländisch"].map((l) => `<option>${l}</option>`).join("")}</select></label>
        <label>Quelle <select id="u-quelle"><option value="text">Eingegebener Text</option>${state.docs.map((d) => `<option value="${d.id}">${esc(d.name)} (${d.pages} S.)</option>`).join("")}</select></label>
      </div>
      <div class="zeile">
        <label>Glossar <select id="u-glossar"><option value="">– ohne Glossar –</option>${state.glossaries.map((g) => `<option value="${g.id}">${esc(g.name)} (${anzahl(g.entries.length, "Begriff", "Begriffe")})</option>`).join("")}</select></label>
        <a href="#glossar" class="klein">Glossare bearbeiten →</a>
      </div>
      <div id="u-textbox"><label>Text <textarea id="u-text" rows="8" placeholder="Text einfügen …"></textarea></label></div>
      <div id="u-seiten" class="zeile" hidden><label>Von Seite <input id="u-von" type="number" value="1" class="kurz"></label><label>bis <input id="u-bis" type="number" class="kurz"></label><span class="klein">Große Bücher kosten entsprechend viele API-Tokens. Für Massenübersetzung lohnt sich ein günstigeres Modell (Einstellungen).</span></div>
      <div class="zeile"><button id="u-los">Übersetzen</button><button id="u-stop" class="zweit" hidden>Stopp</button><button id="u-dl" class="zweit">⬇ Als Markdown</button><span id="u-status" class="klein"></span></div>
    </section>
    <section class="karte"><div id="u-ausgabe" class="md uebersetzung"></div></section>`;
  $("#u-ziel").value = state.settings.language || "Deutsch";
  $("#u-glossar").value = activeGlossary()?.id || "";
  $("#u-quelle").onchange = () => {
    const isText = $("#u-quelle").value === "text";
    $("#u-textbox").hidden = !isText; $("#u-seiten").hidden = isText;
    const d = state.docs.find((x) => x.id === $("#u-quelle").value);
    if (d) $("#u-bis").value = Math.min(d.pages, 10);
  };
  let output = "";
  const sys = () => {
    const gl = glossaryPrompt(state.glossaries.find((g) => g.id === $("#u-glossar").value));
    return systemPrompt("", { glossary: false }) + `\n\nDu bist jetzt literarischer Übersetzer für Rollenspielmaterial. Übersetze ins ${$("#u-ziel").value}. Behalte Ton, Atmosphäre, Formatierung (Überschriften, Listen, Tabellen als Markdown), Spielwerte und Zahlen exakt bei.${gl ? ` Halte dich strikt an das Glossar: Kommt ein Begriff der linken Seite vor, verwende genau die rechte Seite.\n\n${gl}` : ""}\n\nGib nur die Übersetzung aus, ohne Kommentar.`;
  };
  $("#u-los").onclick = async () => {
    if (needKey()) return;
    const src = $("#u-quelle").value;
    output = "";
    const out = $("#u-ausgabe");
    translateAbort = new AbortController();
    $("#u-stop").hidden = false;
    try {
      if (src === "text") {
        const t = $("#u-text").value; if (!t.trim()) return;
        output = await streamInto(out, { system: sys(), messages: [{ role: "user", content: t }], signal: translateAbort.signal });
      } else {
        const von = Number($("#u-von").value) || 1, bis = Number($("#u-bis").value) || von;
        const parts = (await docText(src)).filter((c) => c.page >= von && c.page <= bis);
        // Seitenweise bündeln (~6000 Zeichen pro Anfrage)
        const batches = [];
        let cur = { pages: [], text: "" };
        for (const c of parts) {
          if (cur.text.length + c.text.length > 6000 && cur.text) { batches.push(cur); cur = { pages: [], text: "" }; }
          if (!cur.pages.includes(c.page)) { cur.pages.push(c.page); cur.text += `\n\n[Seite ${c.page}]\n`; }
          cur.text += c.text + "\n";
        }
        if (cur.text) batches.push(cur);
        out.innerHTML = "";
        for (let i = 0; i < batches.length; i++) {
          $("#u-status").textContent = `Teil ${i + 1} von ${batches.length} (Seiten ${batches[i].pages[0]}–${batches[i].pages.at(-1)})`;
          const div = document.createElement("div"); out.appendChild(div);
          const prev = output.slice(-1200);
          const t = await streamInto(div, {
            system: sys(),
            messages: [{ role: "user", content: `${prev ? `(Zum Anschluss – Ende der bisherigen Übersetzung, NICHT erneut übersetzen:\n${prev}\n)\n\n` : ""}Übersetze folgenden Abschnitt. Die PDF-Textextraktion kann Zeilenumbrüche zerrissen haben – setze Absätze sinnvoll. Behalte die [Seite N]-Marker.\n\n${batches[i].text}` }],
            signal: translateAbort.signal,
          });
          output += "\n\n" + t;
        }
        $("#u-status").textContent = "Fertig.";
      }
    } catch (e) { if (translateAbort?.signal.aborted) $("#u-status").textContent = "Abgebrochen."; }
    $("#u-stop").hidden = true;
  };
  $("#u-stop").onclick = () => translateAbort?.abort();
  $("#u-dl").onclick = () => output ? download("uebersetzung.md", output, "text/markdown") : toast("Noch nichts übersetzt.", "warn");
}


// ======================================================================
// Ansicht: Glossar (pro Regelsystem)
// ======================================================================
const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

function viewGlossar(main) {
  const g = activeGlossary();
  main.innerHTML = `
    <section class="karte">
      <div class="kopf"><h2>Glossar</h2><div><button id="g-neu">+ Neues Glossar</button></div></div>
      <p class="klein">Ein Glossar pro Regelsystem (z. B. „D&amp;D 5e EN→DE“, „DSA 5“). Das <b>aktive Glossar</b> gilt automatisch für Übersetzung, „Ideen &amp; Fragen“, Generatoren und KI-Spielleitung – so heißen Hit Points überall gleich.</p>
      ${state.glossaries.length ? `
      <div class="zeile">
        <label>Aktives Glossar <select id="g-wahl">${state.glossaries.map((x) => `<option value="${x.id}">${esc(x.name)} (${x.entries.length})</option>`).join("")}</select></label>
        <button id="g-umbenennen" class="zweit">✎ Umbenennen</button>
        <button id="g-loeschen" class="zweit">Löschen</button>
      </div>` : `<p class="leer">Noch kein Glossar. Lege eins an – oder lass dir eins aus einem Regelwerk vorschlagen.</p>`}
    </section>
    ${g ? `
    <section class="karte">
      <div class="kopf"><h2>${esc(g.name)} <small class="klein">${anzahl(g.entries.length, "Begriff", "Begriffe")}</small></h2></div>
      <div class="zeile kompakt">
        <input id="g-orig" placeholder="Original, z. B. Hit Points"><input id="g-ueb" placeholder="Übersetzung, z. B. Lebenspunkte"><input id="g-notiz" placeholder="Notiz (optional)"><button id="g-add">+</button>
      </div>
      <input id="g-filter" placeholder="Begriffe filtern …">
      <table class="tabelle glossar"><thead><tr><th>Original</th><th>Übersetzung</th><th>Notiz</th><th></th></tr></thead><tbody id="g-liste"></tbody></table>
    </section>
    <section class="karte">
      <h2>Begriffe sammeln</h2>
      <div class="zeile">
        <label>Aus Buch <select id="g-buch">${state.docs.length ? state.docs.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("") : `<option value="">– keine Bücher in der Bibliothek –</option>`}</select></label>
        <label>Zielsprache <select id="g-ziel">${["Deutsch", "Englisch", "Französisch", "Spanisch", "Italienisch"].map((l) => `<option>${l}</option>`).join("")}</select></label>
        <button id="g-ki">Begriffe vorschlagen</button>
      </div>
      <p class="klein">Die KI liest Stichproben aus dem Buch und schlägt Fachbegriffe (Attribute, Proben, Zustände, Ausrüstung, Eigennamen) mit Übersetzung vor. Du wählst aus, was übernommen wird.</p>
      <div class="zeile">
        <button id="g-einfuegen" class="zweit">Liste einfügen</button>
        <label class="datei zweit">⬆ CSV importieren<input type="file" id="g-import" accept=".csv,.txt,.tsv"></label>
        <button id="g-export" class="zweit">⬇ CSV exportieren</button>
      </div>
    </section>` : ""}`;

  $("#g-neu").onclick = () => dialog(`<h3>Neues Glossar</h3>
      <label>Name (Regelsystem und Sprachrichtung) <input id="d-gname" placeholder="z. B. D&D 5e EN→DE" required></label>`,
    () => { createGlossary($("#d-gname").value.trim() || "Neues System"); route(); }, "Anlegen");
  if (!g) return;

  $("#g-wahl").value = g.id;
  $("#g-wahl").onchange = (e) => { state.activeGlossary = e.target.value; save(); route(); };
  $("#g-umbenennen").onclick = () => { const n = prompt("Neuer Name:", g.name); if (n?.trim()) { g.name = n.trim(); save(); route(); } };
  $("#g-loeschen").onclick = () => {
    if (!confirm(`Glossar „${g.name}“ mit ${g.entries.length} Begriffen löschen?`)) return;
    state.glossaries = state.glossaries.filter((x) => x.id !== g.id);
    state.activeGlossary = state.glossaries[0]?.id || ""; save(); route();
  };

  const renderList = () => {
    const f = $("#g-filter").value.trim().toLowerCase();
    const rows = g.entries.map((e, i) => [e, i]).filter(([e]) => !f || `${e.orig} ${e.ueb} ${e.notiz}`.toLowerCase().includes(f));
    $("#g-liste").innerHTML = rows.length
      ? rows.map(([e, i]) => `<tr data-i="${i}"><td><input data-f="orig" value="${esc(e.orig)}"></td><td><input data-f="ueb" value="${esc(e.ueb)}"></td><td><input data-f="notiz" value="${esc(e.notiz)}"></td><td><button class="mini" data-act="del" title="Löschen">✕</button></td></tr>`).join("")
      : `<tr><td colspan="4" class="leer">${g.entries.length ? "Kein Treffer." : "Noch keine Begriffe."}</td></tr>`;
  };
  renderList();
  $("#g-filter").oninput = renderList;
  const add = () => {
    const e = { orig: $("#g-orig").value.trim(), ueb: $("#g-ueb").value.trim(), notiz: $("#g-notiz").value.trim() };
    if (!e.orig || !e.ueb) return toast("Original und Übersetzung ausfüllen.", "warn");
    const r = mergeEntries(g, [e]);
    if (r.geaendert) toast(`„${e.orig}“ gab es schon – aktualisiert.`);
    $("#g-orig").value = $("#g-ueb").value = $("#g-notiz").value = ""; $("#g-orig").focus();
    route();
  };
  $("#g-add").onclick = add;
  $$("#g-orig, #g-ueb, #g-notiz").forEach((el) => el.addEventListener("keydown", (e) => e.key === "Enter" && add()));
  $("#g-liste").addEventListener("change", (e) => {
    const tr = e.target.closest("tr[data-i]"); if (!tr || !e.target.dataset.f) return;
    g.entries[Number(tr.dataset.i)][e.target.dataset.f] = e.target.value.trim(); save();
  });
  $("#g-liste").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act=del]"); if (!b) return;
    g.entries.splice(Number(b.closest("tr").dataset.i), 1); save(); route();
  });

  const report = (r) => { toast(`${r.neu} neue Begriffe${r.geaendert ? `, ${r.geaendert} aktualisiert` : ""}.`); route(); };
  $("#g-einfuegen").onclick = () => dialog(`<h3>Liste einfügen</h3>
      <p class="klein">Eine Zeile pro Begriff: <code>Original = Übersetzung (Notiz)</code>. Auch Tabellen aus Excel (Spalten) oder CSV mit ; gehen.</p>
      <textarea id="d-liste" rows="10" placeholder="Hit Points = Lebenspunkte&#10;Saving Throw = Rettungswurf&#10;Armor Class = Rüstungsklasse (RK)"></textarea>`,
    () => { const list = parseEntries($("#d-liste").value); list.length ? report(mergeEntries(g, list)) : toast("Keine Begriffe erkannt.", "warn"); }, "Übernehmen");
  $("#g-import").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const list = parseEntries((await f.text()).replace(/^﻿/, ""));
    list.length ? report(mergeEntries(g, list)) : toast("Keine Begriffe in der Datei erkannt.", "warn");
  };
  $("#g-export").onclick = () => g.entries.length ? download(`glossar-${g.name.replace(/[^\wäöüÄÖÜß-]+/g, "_")}.csv`, toCSV(g), "text/csv") : toast("Glossar ist leer.", "warn");
  $("#g-ziel").value = state.settings.language || "Deutsch";
  $("#g-ki").onclick = () => suggestGlossary(g, $("#g-buch").value, $("#g-ziel").value, $("#g-ki"));
}

/** KI schlägt Glossarbegriffe aus Stichproben eines Buchs vor. */
async function suggestGlossary(g, docId, target, btn) {
  if (!docId) return toast("Erst ein Buch in der Bibliothek laden.", "warn");
  if (needKey()) return;
  const doc = state.docs.find((d) => d.id === docId);
  btn.disabled = true; btn.textContent = "Lese Buch …";
  let list = [];
  try {
    const parts = await docText(docId);
    // Gleichmäßig verteilte Stichproben, insgesamt höchstens ~36.000 Zeichen
    const budget = 36000, step = Math.max(1, Math.ceil(parts.reduce((n, c) => n + c.text.length, 0) / budget));
    let sample = "";
    for (let i = 0; i < parts.length && sample.length < budget; i += step) sample += `\n[S. ${parts[i].page}] ${parts[i].text.slice(0, 1500)}`;
    const known = g.entries.slice(0, 300).map((e) => e.orig).join(", ");
    btn.textContent = "Denkt nach …";
    const j = await askJSON({
      system: systemPrompt("", { glossary: false }),
      effort: "low",
      prompt: `Erstelle Glossar-Vorschläge für das Regelwerk „${doc?.name}“ (Glossar „${g.name}“). Zielsprache: ${target}.
Sammle bis zu 60 wiederkehrende Fachbegriffe: Spielmechanik (Proben, Würfe, Attribute, Fertigkeiten, Zustände, Kampfbegriffe), Ausrüstungs- und Zauberkategorien, wichtige Eigennamen der Spielwelt.
- Ist das Buch nicht in der Zielsprache: "ueb" ist die gebräuchliche offizielle Übersetzung, falls bekannt, sonst ein guter Vorschlag (dann notiz: "Vorschlag").
- Ist das Buch schon in der Zielsprache: "ueb" = derselbe Begriff, "notiz" = sehr kurze Erklärung.
- Notizen höchstens 8 Wörter. Keine allgemeinen Alltagswörter.
${known ? `- Diese Begriffe gibt es schon, nicht wiederholen: ${known}\n` : ""}JSON-Array: [{"orig": string, "ueb": string, "notiz": string}]

AUSZÜGE AUS DEM BUCH:
${sample}`,
    });
    list = (Array.isArray(j) ? j : j.begriffe || j.entries || []).filter((e) => e?.orig && e?.ueb);
  } catch (e) { toast(errMsg(e), "fehler"); }
  btn.disabled = false; btn.textContent = "Begriffe vorschlagen";
  if (!list.length) return toast("Keine neuen Begriffe gefunden.", "warn");
  dialog(`<h3>${list.length} Vorschläge für „${esc(g.name)}“</h3>
    <p class="klein"><button type="button" class="mini" id="d-alle">alle</button> <button type="button" class="mini" id="d-keine">keine</button></p>
    <div class="foe-auswahl">${list.map((e, i) => `<label><input type="checkbox" data-i="${i}" checked> <b>${esc(e.orig)}</b> → ${esc(e.ueb)} ${e.notiz ? `<small>${esc(e.notiz)}</small>` : ""}</label>`).join("")}</div>`,
    (d) => {
      const chosen = $$("input[data-i]", d).filter((c) => c.checked).map((c) => list[Number(c.dataset.i)]);
      if (!chosen.length) return;
      const r = mergeEntries(g, chosen);
      toast(`${r.neu} Begriffe übernommen${r.geaendert ? `, ${r.geaendert} aktualisiert` : ""}.`);
      if (location.hash === "#glossar") route();
    }, "Übernehmen");
  $("#d-alle").onclick = () => $$(".foe-auswahl input").forEach((c) => (c.checked = true));
  $("#d-keine").onclick = () => $$(".foe-auswahl input").forEach((c) => (c.checked = false));
}

// ======================================================================
// Ansicht: KI-Spielleitung (Beta)
// ======================================================================
function viewSpielleitung(main) {
  main.innerHTML = `
    <div class="hinweis"><b>Beta:</b> Die KI leitet eine Szene. Sie fordert Würfe an – ihr würfelt mit den Buttons. Ereignisse können ins Sitzungslog übernommen werden, damit eine menschliche SL später weitermachen kann.</div>
    <div class="chat-layout">
      <section class="karte schnell">
        <h3>Einstellungen</h3>
        <label>Abenteuer/Quelle <select id="g-buch"><option value="">– keins (frei erfinden) –</option>${state.docs.filter((d) => d.kind !== "regelwerk").map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
        <label>Szene / Startpunkt <textarea id="g-start" rows="3" placeholder="z. B. Die Gruppe kommt bei Regen in Kesselbruck an. Kinder sind verschwunden.">${esc(state.campaign.pitch)}</textarea></label>
        <div class="klein">Spielende: ${state.characters.length ? state.characters.map((c) => esc(c.data.name || "?")).join(", ") : "keine Charaktere angelegt (Charaktere-Seite)"}</div>
        <label class="klein"><input type="checkbox" id="g-auto"> Würfe automatisch würfeln</label>
        <label class="klein"><input type="checkbox" id="g-klang" ${state.gmKlang ? "checked" : ""}> KI steuert die Klangkulisse</label>
        <button id="g-neu">▶ Neue Szene starten</button>
        <button id="g-log" class="zweit">Ereignisse ins Log</button>
        <button id="g-leer" class="zweit">Verlauf leeren</button>
      </section>
      <section class="karte chat">
        <div id="g-verlauf" class="verlauf"></div>
        <div class="eingabe">
          <textarea id="g-text" rows="2" placeholder="Was tut ihr? z. B. „Mara untersucht die Spuren am Brunnen."  (Strg+Enter)"></textarea>
          <button id="g-senden">Handeln</button>
        </div>
      </section>
    </div>`;
  const verlauf = $("#g-verlauf");
  const render = () => {
    verlauf.innerHTML = state.gm.map((m) => m.role === "user" ? `<div class="bubble du">${esc(m.content)}</div>` : `<div class="bubble ki erzaehler"><div class="md">${gmFormat(m.content)}</div></div>`).join("") || '<p class="leer">Starte eine Szene.</p>';
    verlauf.scrollTop = verlauf.scrollHeight;
  };
  render();
  const gmSystem = async (query) => {
    const chars = state.characters.map((c) => `- ${c.data.name}: ${Object.entries(c.data).filter(([k]) => k !== "name").map(([k, v]) => `${k}=${String(v).slice(0, 80)}`).join("; ")}`).join("\n");
    let ctx = memoryContext(6000);
    const ruleHits = await scopedSearch(query + " Probe Regel", { k: 5, kinds: RULE_KINDS });
    const bookId = $("#g-buch").value;
    const advHits = bookId ? await search(query, { k: 5, docIds: [bookId] }) : [];
    return systemPrompt(`${ctx}\n\nSPIELERCHARAKTERE:\n${chars || "(keine angelegt – frage nach Namen und Konzepten)"}\n\n${formatExcerpts([...ruleHits, ...advHits])}`, ) +
      `\n\nDU BIST JETZT DIE SPIELLEITUNG.
- Erzähle lebendig in der zweiten Person Plural, 1-3 kurze Absätze, dann frage: „Was tut ihr?" oder sprich einzelne Figuren an.
- Entscheide nie für die Spielercharaktere.
- Wenn eine Handlung unsicher ist, fordere einen Wurf an, exakt in dieser Form auf eigener Zeile: [WURF: Charaktername | Probe | Würfelausdruck | Schwierigkeit]  z. B. [WURF: Mara | Spurenlesen | 1W20+4 | 12]. Erzähle das Ergebnis erst, wenn der Wurf gemeldet wurde.
- Nutze das Regelwerk aus den Auszügen. Nutze das Abenteuer aus den Auszügen als Handlungsgerüst, verrate aber keine Geheimnisse, die die Figuren noch nicht entdeckt haben.
- Halte Spannung, Fairness und Kontinuität mit dem Gedächtnis.${$("#g-klang").checked ? GM_SOUND_PROMPT : ""}`;
  };
  const turn = async (userText) => {
    if (needKey()) return;
    state.gm.push({ role: "user", content: userText });
    render();
    const box = document.createElement("div"); box.className = "bubble ki erzaehler"; box.innerHTML = '<div class="md"></div>'; verlauf.appendChild(box);
    try {
      const system = await gmSystem(state.gm.slice(-4).map((m) => m.content).join(" "));
      let text = "";
      box.querySelector(".md").innerHTML = '<p class="denkt">Die Spielleitung überlegt …</p>';
      text = await ask({ system, messages: state.gm.slice(-30).map((m) => ({ role: m.role, content: m.content })), onText: (t) => { text += t; box.querySelector(".md").innerHTML = gmFormat(text); verlauf.scrollTop = verlauf.scrollHeight; } });
      state.gm.push({ role: "assistant", content: text }); save(); render();
      if ($("#g-klang").checked) applyGmSound(text);
      if ($("#g-auto").checked) autoRolls(text);
    } catch (e) { state.gm.pop(); box.innerHTML = `<p class="fehler">${esc(errMsg(e))}</p>`; }
  };
  const autoRolls = (text) => {
    const reqs = [...text.matchAll(/\[WURF:\s*([^|\]]+)\|([^|\]]+)\|([^|\]]+)\|?([^\]]*)\]/g)];
    if (!reqs.length) return;
    const res = reqs.map((m) => rollLine(m)).join("\n");
    turn(res);
  };
  const rollLine = (m) => {
    const [, who, what, expr, dc] = m.map((s) => (s || "").trim());
    try { const r = roll(expr); return `${who} würfelt ${what}: ${expr} = ${r.total}${dc ? ` (Schwierigkeit ${dc})` : ""}`; } catch { return `${who} – ${what}: Würfelausdruck „${expr}" unverständlich`; }
  };
  $("#g-klang").onchange = (e) => { state.gmKlang = e.target.checked; save(); if (!e.target.checked) Sound.stopAll(); };
  // Ton im Klick freischalten, damit die spätere KI-Antwort abspielen darf
  $(".chat-layout", main).addEventListener("click", (e) => { if ($("#g-klang").checked && e.target.closest("#g-senden, #g-neu, .wurfknopf")) Sound.unlock(); });
  verlauf.addEventListener("click", (e) => {
    const b = e.target.closest("button.wurfknopf"); if (!b) return;
    const m = JSON.parse(decodeURIComponent(b.dataset.m));
    b.disabled = true;
    turn(rollLine(m));
  });
  $("#g-senden").onclick = () => { const t = $("#g-text").value.trim(); if (!t) return; $("#g-text").value = ""; turn(t); };
  $("#g-text").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("#g-senden").click(); });
  $("#g-neu").onclick = () => { state.gm = []; turn(`Starte die Szene. Ausgangslage: ${$("#g-start").value || "frei"}. Beginne mit einem atmosphärischen Einstieg.`); };
  $("#g-leer").onclick = () => { if (confirm("Verlauf leeren?")) { state.gm = []; save(); render(); } };
  $("#g-log").onclick = async () => {
    if (needKey() || !state.gm.length) return;
    try {
      const sum = await ask({ system: systemPrompt(), messages: [{ role: "user", content: "Fasse diese KI-geleitete Szene in 5-10 knappen Logeinträgen (Stichpunkte, je eine Zeile, Fakten und Entscheidungen) zusammen:\n\n" + state.gm.map((m) => `${m.role === "user" ? "SPIELER" : "SL"}: ${m.content}`).join("\n\n").slice(-30000) }], effort: "low" });
      const s = currentSession();
      sum.split("\n").map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, "").trim()).filter(Boolean).forEach((t) => state.log.push({ id: uid(), session: s, text: t, ts: Date.now() }));
      save(); toast("Ereignisse ins Sitzungslog übernommen.");
    } catch (e) { toast(errMsg(e), "fehler"); }
  };
}
const GM_SOUND_PROMPT = `

KLANGKULISSE: Du steuerst Musik und Geräusche am Tisch mit Markern, jeweils auf eigener Zeile am Ende deiner Antwort.
Setze sie nur, wenn sich die Stimmung spürbar ändert (Szenenwechsel, Kampfbeginn, Schreckmoment) – meistens gar keinen.
- [STIMMUNG: id]  Musik. ids: ${Sound.MUSIC.map((m) => m.id).join(", ")}, stille
- [ATMO: id, id]  Hintergrundgeräusche (ersetzt die bisherigen). ids: ${Sound.AMBIENCE.map((a) => a.id).join(", ")}, keine
- [KLANG: id]  ein einzelnes Geräusch genau jetzt. ids: ${Sound.EFFECTS.map((e) => e.id).join(", ")}
Passe die Musik zum Genre der Kampagne (Fantasy, Horror, Sci-Fi).`;

const SOUND_MARK = /\[(STIMMUNG|ATMO|KLANG):\s*([^\]]*)\]/gi;
function applyGmSound(text) {
  for (const [, kind, raw] of text.matchAll(SOUND_MARK)) {
    const ids = raw.split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const k = kind.toUpperCase();
    if (k === "STIMMUNG") {
      const id = ids[0];
      if (id === "stille") Sound.stopMusic();
      else if (Sound.MUSIC.some((m) => m.id === id)) Sound.playMusic(id, { toggle: false });
    }
    if (k === "ATMO") Sound.setAmbience(ids.includes("keine") ? [] : ids);
    if (k === "KLANG") ids.filter((id) => Sound.EFFECTS.some((e) => e.id === id)).forEach((id) => Sound.playEffect(id));
  }
}
function soundChip(kind, raw) {
  const ids = raw.split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const name = (list, id) => list.find((x) => x.id === id)?.name || id;
  const k = kind.toUpperCase();
  const label = k === "STIMMUNG" ? (ids[0] === "stille" ? "Musik aus" : name(Sound.MUSIC, ids[0]))
    : k === "ATMO" ? (ids.includes("keine") ? "Atmosphäre aus" : ids.map((id) => name(Sound.AMBIENCE, id)).join(" + "))
    : ids.map((id) => name(Sound.EFFECTS, id)).join(", ");
  return `<span class="klang-chip" title="Klangkulisse">${esc(label)}</span>`;
}

function gmFormat(text) {
  // Wurf-Anforderungen in Knöpfe umwandeln (nach dem Markdown-Rendern, mit sicher kodierten Daten)
  const reqs = [];
  const withMarkers = text.replace(/\[WURF:\s*([^|\]]+)\|([^|\]]+)\|([^|\]]+)\|?([^\]]*)\]/g, (...m) => { reqs.push(m.slice(0, 5)); return `§§WURF${reqs.length - 1}§§`; });
  const chips = [];
  const withSound = withMarkers.replace(SOUND_MARK, (_, k, raw) => { chips.push(soundChip(k, raw)); return `§§KLANG${chips.length - 1}§§`; });
  let html = md(withSound);
  chips.forEach((c, i) => { html = html.replace(`§§KLANG${i}§§`, c); });
  reqs.forEach((m, i) => {
    const [, who, what, expr, dc] = m.map((s) => (s || "").trim());
    html = html.replace(`§§WURF${i}§§`, `<button class="wurfknopf" data-m="${encodeURIComponent(JSON.stringify(m))}">${esc(who)}: ${esc(what)} (${esc(expr)}${dc ? `, SG ${esc(dc)}` : ""})</button>`);
  });
  return html;
}

// ======================================================================
// Ansicht: Einstellungen
// ======================================================================
function viewEinstellungen(main) {
  const s = state.settings;
  main.innerHTML = `
    <section class="karte">
      <h2>KI-Anbieter</h2>
      <div class="anbieter-wahl">
        <label class="anbieter"><input type="radio" name="s-anbieter" value="claude" ${usesClaude() ? "checked" : ""}> <b>Claude</b> (Anthropic) <span class="klein">– beste Qualität und bestes Deutsch, kostet nach Verbrauch</span></label>
        <label class="anbieter"><input type="radio" name="s-anbieter" value="compat" ${usesClaude() ? "" : "checked"}> <b>Kostenlos / lokal</b> <span class="klein">– OpenRouter, Groq oder Ollama; mit Tageslimits und schwächeren Modellen</span></label>
      </div>
    </section>
    <section class="karte" id="s-claude" ${usesClaude() ? "" : "hidden"}>
      <h2>Claude-Verbindung</h2>
      <p class="klein">Die KI-Funktionen nutzen die Claude-API von Anthropic mit <b>deinem eigenen API-Schlüssel</b>. Einen Schlüssel bekommst du in der <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">Anthropic Console</a> (Abrechnung nach Verbrauch).
      Der Schlüssel wird nur in diesem Browser gespeichert und direkt an api.anthropic.com geschickt. Nutze die App nur auf deinen eigenen Geräten und teile keine Exporte, die den Schlüssel enthalten (der Export lässt ihn weg).</p>
      <label>API-Schlüssel <input id="s-key" type="password" value="${esc(s.apiKey)}" placeholder="sk-ant-…" autocomplete="off"></label>
      <div class="zeile"><button id="s-test" class="zweit">Verbindung testen</button><span id="s-testerg" class="klein"></span></div>
      <details class="erweitert"><summary>Erweitert: Modell und Denktiefe</summary>
        <p class="klein">Das Modell bestimmt Qualität und Preis jeder KI-Antwort. Für den Spielabend reicht der Standard; „Beste Qualität“ lohnt für das Orakel und lange Texte.</p>
        <label>Modell <select id="s-model">
          <option value="claude-sonnet-5-5">Claude Sonnet 5.5 – ausgewogen und günstiger (Standard für neue Nutzer)</option>
          <option value="claude-opus-5-5">Claude Opus 5.5 – beste Qualität, teurer</option>
          <option value="claude-haiku-5-5">Claude Haiku 5.5 – sehr günstig (z. B. Massenübersetzung)</option>
          <option value="claude-fable-5-2">Claude Fable 5.2 – stärkstes Modell, am teuersten</option>
        </select></label>
        <label>Wie gründlich soll die KI nachdenken? <select id="s-effort"><option value="low">niedrig – schnell</option><option value="medium">mittel</option><option value="high">hoch – gründlich</option></select></label>
        <p class="klein">Am günstigsten: <b>Haiku 5.5</b> – ein ganzer Abend KI-Spielleitung kostet damit grob 0,50 $.</p>
      </details>
    </section>
    <section class="karte" id="s-compat" ${usesClaude() ? "hidden" : ""}>
      <h2>Kostenloser / lokaler Anbieter</h2>
      <label>Anbieter <select id="c-preset">${Object.entries(Compat.PRESETS).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join("")}</select></label>
      <p class="klein" id="c-hinweis"></p>
      <label>Adresse <input id="c-url" placeholder="https://…/v1"></label>
      <label id="c-key-zeile">API-Schlüssel <input id="c-key" type="password" autocomplete="off" placeholder="Schlüssel des Anbieters"></label>
      <div class="zeile">
        <label>Modell <input id="c-model" list="c-modelle" placeholder="Modellname"></label>
        <datalist id="c-modelle"></datalist>
        <button id="c-laden" class="zweit">Modelle laden</button>
      </div>
      <div id="c-modell-liste" class="klein"></div>
      <div class="zeile"><button id="c-test" class="zweit">Verbindung testen</button><span id="c-testerg" class="klein"></span></div>
      <p class="klein">Schlüssel bleiben nur in diesem Browser und kommen nicht in den Export. Hinweis: Funktionen, die genaue Daten brauchen (Gegner, Karten-Beschriftung, Glossar, Handouts), klappen mit kleinen Gratis-Modellen manchmal nicht beim ersten Versuch.</p>
    </section>
    <section class="karte">
      <h2>Allgemein</h2>
      <label>Ausgabesprache <input id="s-lang" value="${esc(s.language)}"></label>
      <label>Eigene Anweisungen an den Assistenten <textarea id="s-system" rows="3" placeholder="z. B. Wir spielen DSA 5. Nutze aventurische Namen. Keine Gewalt gegen Kinder.">${esc(s.system)}</textarea></label>
    </section>
    <section class="karte">
      <h2>Design</h2>
      <label>Aussehen der App <select id="design" aria-label="Design wählen"><option value="fantasy">Fantasy</option><option value="lovecraft">Lovecraft</option><option value="scifi">Sci-Fi</option></select></label>
    </section>
    <section class="karte" id="kosten-karte">
      <div class="kopf"><h2>Kosten & Guthaben</h2><a class="datei" href="${Costs.BILLING_URL}" target="_blank" rel="noopener">Guthaben aufladen ↗</a></div>
      <div id="k-uebersicht"></div>
      <div class="zeile">
        <label>Aktuelles Guthaben laut Console (US-$) <input id="k-guthaben" type="number" min="0" step="0.01" placeholder="z. B. 20"></label>
        <label>Warnen unter (US-$) <input id="k-warn" type="number" min="0" step="0.5" value="${esc(state.costs.warnAt ?? 2)}" class="kurz"></label>
        <button id="k-guthaben-ok" class="zweit">Übernehmen</button>
      </div>
      <p class="klein">Die API kann den Kontostand nicht abfragen und kein Geld aufladen – das geht nur in der <a href="${Costs.BILLING_URL}" target="_blank" rel="noopener">Anthropic Console</a>. Trag nach dem Aufladen den Stand von dort hier ein; die App zieht dann jede KI-Antwort ab (Schätzung nach Preisliste, die genaue Abrechnung steht in der Console). Tipp: In der Console ein monatliches Ausgabenlimit setzen.</p>
      <div class="zeile"><button id="k-reset" class="zweit mini">Zähler zurücksetzen</button></div>
    </section>
    <section class="karte">
      <h2>Daten</h2>
      <p class="klein">Alles liegt lokal im Browser (IndexedDB). Sichere regelmäßig per Export, z. B. vor dem Löschen der Browserdaten oder um auf ein anderes Gerät umzuziehen.</p>
      <div class="zeile">
        <button id="s-export" class="zweit">⬇ Sicherung (ohne Bücher) <small class="groesse" id="g-ohne"></small></button>
        <button id="s-export-voll" class="zweit">⬇ Alles inkl. Bücher <small class="groesse" id="g-voll"></small></button>
        <label class="datei zweit">⬆ Importieren<input type="file" id="s-import" accept=".json"></label>
      </div>
      <div id="g-tabelle" class="klein groessen">Größe wird berechnet …</div>
      <p class="klein">Einzelne Kampagnen sicherst und löschst du auf der Seite <a href="#start">Kampagnen</a> unter „✎ Bearbeiten“.</p>
    </section>
    <section class="karte reset-karte">
      <h2>Komplett zurücksetzen</h2>
      <p>Löscht <b>alles auf diesem Gerät</b>: alle Kampagnen, die Bücher der Bibliothek, Charaktere, eigene Sounds, Glossare, Einstellungen, API-Schlüssel und den Kostenzähler. Danach startet Meisterschirm wie beim ersten Öffnen.</p>
      <p class="klein">Nicht betroffen: andere Geräte und dein Guthaben bei Anthropic.</p>
      <label class="klein"><input type="checkbox" id="s-reset-sich" checked> Vorher eine Sicherung herunterladen (alle Kampagnen, ohne Bücher und Schlüssel)</label>
      <button id="s-reset" class="gefahr">Alles zurücksetzen</button>
    </section>
    <section class="karte klein">
      <h2>Über Meisterschirm <small class="klein">Version ${VERSION}</small></h2>
      <details class="changelog"><summary>Changelog</summary>${changelogHTML()}</details>
      <p>Version 0.6 · <a href="impressum.html">ℹ️ Impressum &amp; Datenschutz</a> · Hintergrund, Marktanalyse und Fahrplan: <a href="docs/ANALYSE.md" target="_blank">docs/ANALYSE.md</a>.
      Hochgeladene Regelwerke sind urheberrechtlich geschützt. Nutze nur Bücher, die du besitzt, und nur für deine eigene Runde.</p>
    </section>`;
  $("#s-model").value = s.model; $("#s-effort").value = s.effort;
  const showCosts = (k = Costs.summary()) => {
    const el = $("#k-uebersicht"); if (!el) return;
    const rows = Object.entries(k.models).sort((a, b) => b[1].usd - a[1].usd);
    el.innerHTML = `
      <div class="zeile kosten-zahlen">
        <span class="stat">Diese Sitzung: <b>${Costs.usd(k.session)}</b></span>
        <span class="stat">Heute: <b>${Costs.usd(k.today)}</b></span>
        <span class="stat">Dieser Monat: <b>${Costs.usd(k.month)}</b></span>
        <span class="stat">Gesamt: <b>${Costs.usd(k.total)}</b> (${k.calls} Anfragen)</span>
        ${k.left != null ? `<span class="stat ${k.low ? "knapp" : ""}">Guthaben (geschätzt): <b>${Costs.usd(k.left)}</b></span>` : ""}
      </div>
      ${rows.length ? `<table class="tabelle klein"><thead><tr><th>Modell</th><th>Anfragen</th><th>Tokens ein / aus</th><th>Kosten</th></tr></thead><tbody>${rows.map(([m, v]) => `<tr><td>${esc(m)}</td><td>${v.calls}</td><td>${v.in.toLocaleString("de-DE")} / ${v.out.toLocaleString("de-DE")}</td><td>${Costs.usd(v.usd)}</td></tr>`).join("")}</tbody></table>` : `<p class="leer">Noch keine KI-Anfragen gezählt.</p>`}`;
  };
  showCosts();
  costsView = showCosts;
  if (Costs.balanceLeft() != null) $("#k-guthaben").placeholder = `zuletzt eingetragen: ${state.costs.balance.amount}`;
  $("#k-guthaben-ok").onclick = () => {
    const w = Number($("#k-warn").value); if (w >= 0) state.costs.warnAt = w;
    const v = $("#k-guthaben").value.trim();
    if (v !== "") { Costs.setBalance(Number(v)); $("#k-guthaben").value = ""; toast("Guthaben übernommen."); } else { save(); showCosts(); }
  };
  $("#k-reset").onclick = () => { if (confirm("Kostenzähler und eingetragenes Guthaben zurücksetzen?")) Costs.resetCosts(); };
  const bind = (id, key) => $(id).addEventListener("change", (e) => { s[key] = e.target.value.trim(); save(); });
  bind("#s-key", "apiKey"); bind("#s-model", "model"); bind("#s-effort", "effort"); bind("#s-lang", "language"); bind("#s-system", "system");
  // ---------- Anbieter ----------
  $$('input[name="s-anbieter"]').forEach((r) => (r.onchange = () => {
    s.provider = r.value === "claude" ? "claude" : "compat"; save();
    $("#s-claude").hidden = s.provider !== "claude"; $("#s-compat").hidden = s.provider === "claude";
  }));
  s.compat = s.compat || {};
  const cc = s.compat;
  for (const k of ["keys", "models", "baseUrls"]) cc[k] = cc[k] || {};
  const fillCompat = () => {
    const c = Compat.cfg(), p = Compat.PRESETS[c.preset];
    $("#c-preset").value = c.preset;
    $("#c-hinweis").innerHTML = esc(p.hint) + (p.keyUrl ? ` <a href="${p.keyUrl}" target="_blank" rel="noopener">${p.needsKey ? "Schlüssel holen ↗" : "Herunterladen ↗"}</a>` : "");
    $("#c-url").value = c.baseUrl; $("#c-key").value = c.apiKey; $("#c-model").value = c.model;
    $("#c-key-zeile").hidden = !p.needsKey && c.preset !== "eigen";
    $("#c-modelle").innerHTML = ""; $("#c-modell-liste").textContent = "";
  };
  fillCompat();
  $("#c-preset").onchange = (e) => { cc.preset = e.target.value; save(); fillCompat(); };
  $("#c-url").onchange = (e) => { cc.baseUrls[Compat.cfg().preset] = e.target.value.trim(); save(); };
  $("#c-key").onchange = (e) => { cc.keys[Compat.cfg().preset] = e.target.value.trim(); save(); };
  $("#c-model").onchange = (e) => { cc.models[Compat.cfg().preset] = e.target.value.trim(); save(); };
  $("#c-laden").onclick = async () => {
    cc.keys[Compat.cfg().preset] = $("#c-key").value.trim(); cc.baseUrls[Compat.cfg().preset] = $("#c-url").value.trim(); save();
    $("#c-modell-liste").textContent = "Lade …";
    try {
      const list = await Compat.listModels();
      $("#c-modelle").innerHTML = list.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${m.ctx ? ` (${Math.round(m.ctx / 1000)}k)` : ""}</option>`).join("");
      $("#c-modell-liste").textContent = list.length ? `${list.length} Modelle gefunden – ins Feld „Modell“ tippen oder auswählen.${Compat.cfg().preset === "openrouter" ? " Tipp: große Modelle (70B und mehr) liefern bessere Ergebnisse." : ""}` : "Keine passenden Modelle gefunden.";
      if (!$("#c-model").value && list[0]) { $("#c-model").value = list[0].id; cc.models[Compat.cfg().preset] = list[0].id; save(); }
    } catch (e) { $("#c-modell-liste").textContent = "" + errMsg(e); }
  };
  $("#c-test").onclick = async () => {
    cc.keys[Compat.cfg().preset] = $("#c-key").value.trim(); cc.baseUrls[Compat.cfg().preset] = $("#c-url").value.trim(); cc.models[Compat.cfg().preset] = $("#c-model").value.trim(); save();
    $("#c-testerg").textContent = "Teste …";
    try { $("#c-testerg").textContent = "" + (await testKey()); } catch (e) { $("#c-testerg").textContent = "" + errMsg(e); }
  };
  $("#s-test").onclick = async () => {
    s.apiKey = $("#s-key").value.trim(); save();
    $("#s-testerg").textContent = "Teste …";
    try { $("#s-testerg").textContent = "" + (await testKey()); } catch (e) { $("#s-testerg").textContent = "" + errMsg(e); }
  };
  // Wie viel Platz belegt Meisterschirm im Browser?
  (async () => {
    const size = (x) => (x == null || (typeof x === "object" && !Object.keys(x).length) ? 0 : new Blob([typeof x === "string" ? x : JSON.stringify(x)]).size);
    const mb = (n) => (!n ? "–" : n >= 1e9 ? `${(n / 1e9).toFixed(1).replace(".", ",")} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")} MB` : n < 1e3 ? "unter 1 KB" : `${Math.round(n / 1e3)} KB`);
    try {
      const active = size(state), others = size(await Camp.inactiveAll()), books = size(await chunks.all());
      let audio = 0, scans = 0;
      for (const d of state.docs) if (d.scan) scans += (await kv.get("scan:" + d.id))?.size || 0;
      for (const c of state.customSounds || []) { const b = await kv.get("audio:" + c.id); audio += b?.size || 0; }
      const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
      const ohne = active + others, voll = ohne + books;
      if (!$("#g-tabelle")) return;
      $("#g-ohne").textContent = `· ca. ${mb(ohne)}`;
      $("#g-voll").textContent = `· ca. ${mb(voll)}`;
      $("#g-tabelle").innerHTML = `<table class="tabelle klein"><tbody>
        <tr><td>Aktive Kampagne und Einstellungen</td><td>${mb(active)}</td></tr>
        <tr><td>Weitere Kampagnen (${Math.max(0, state.campaigns.length - 1)})</td><td>${mb(others)}</td></tr>
        <tr><td>Bücher der Bibliothek (${state.docs.length})</td><td>${mb(books)}</td></tr>
        <tr><td>Eigene Sounds (${(state.customSounds || []).length})</td><td>${mb(audio)}</td></tr>
        ${scans ? `<tr><td>PDFs von Scan-Büchern (bis zum Fertiglesen)</td><td>${mb(scans)}</td></tr>` : ""}
        <tr><th>Zusammen</th><th>${mb(voll + audio + scans)}</th></tr></tbody></table>
        ${est?.quota ? `<p>Der Browser erlaubt dieser Seite bis zu ca. ${mb(est.quota)}${est.usage ? ` – belegt sind ${mb(est.usage)} (inkl. Offline-Speicher der App)` : ""}.</p>` : ""}
        <p>Eigene Sounds sind in keiner Sicherung enthalten.</p>`;
    } catch (e) { if ($("#g-tabelle")) $("#g-tabelle").textContent = "Größe konnte nicht berechnet werden."; }
  })();
  const exportData = async (full) => {
    const data = JSON.parse(JSON.stringify(state));
    data.settings.apiKey = "";
    if (data.settings.compat) data.settings.compat.keys = {};
    const out = { app: "meisterschirm", version: 1, exported: new Date().toISOString(), state: data, kampagnen: await Camp.inactiveAll() };
    if (full) out.chunks = await chunks.all();
    download(`meisterschirm-${(state.campaign.name || "kampagne").replace(/\W+/g, "_")}${full ? "-voll" : ""}.json`, JSON.stringify(out), "application/json");
  };
  $("#s-export").onclick = () => exportData(false);
  $("#s-export-voll").onclick = () => exportData(true);
  $("#s-import").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== "meisterschirm") throw new Error("Keine Meisterschirm-Datei.");
      if (!confirm("Aktuelle Daten durch den Import ersetzen?")) return;
      const key = state.settings.apiKey;
      j.state.settings.apiKey = key;
      j.state.settings.compat = { ...(j.state.settings.compat || {}), keys: state.settings.compat?.keys || {} };
      if (j.chunks) { await chunks.clear(); await chunks.putMany(j.chunks); }
      await Camp.clearAll();
      await Camp.restoreAll(j.kampagnen);
      await replaceState(j.state);
      toast("Import erfolgreich."); location.reload();
    } catch (err) { toast(errMsg(err), "fehler"); }
  };
  $("#s-reset").onclick = () => {
    const d = dialog(`<h3>Wirklich alles löschen?</h3>
      <p>Das lässt sich nicht rückgängig machen${$("#s-reset-sich").checked ? " – die Sicherung wird vorher heruntergeladen" : ""}.</p>
      <label>Zur Bestätigung <b>LÖSCHEN</b> eintippen <input id="d-wort" autocomplete="off"></label>`, async () => {
      if ($("#d-wort").value.trim().toUpperCase() !== "LÖSCHEN") return toast("Nicht zurückgesetzt – Bestätigungswort fehlte.", "warn");
      if ($("#s-reset-sich").checked) { await exportData(false); await new Promise((r) => setTimeout(r, 600)); }
      Sound.stopAll();
      await wipeAll();
      location.replace(location.pathname + "#start"); location.reload();
    }, "Endgültig löschen");
    d.querySelector("button[value=ok]").classList.add("gefahr");
  };
}

// ======================================================================
// Ansicht: Klangkulisse
// ======================================================================
// Eigene Klänge: Metadaten in state.customSounds, Dateien (Blobs) in IndexedDB unter "audio:<id>".
const customUrls = {};
async function customSrc(id) {
  if (!customUrls[id]) {
    const blob = await kv.get("audio:" + id);
    if (!blob) throw new Error("Eigene Klangdatei nicht gefunden.");
    customUrls[id] = URL.createObjectURL(blob);
  }
  return customUrls[id];
}
async function playCustom(c) {
  const src = await customSrc(c.id);
  if (c.type === "musik") Sound.playMusic("eigen:" + c.id, { src });
  else Sound.playEffect("eigen:" + c.id, { src });
}
const allScenes = () => [...Sound.SCENES, ...state.scenes];
async function applyScene(sc) {
  const src = sc.music?.startsWith("eigen:") ? await customSrc(sc.music.slice(6)).catch(() => null) : undefined;
  Sound.setScene({ ...sc, src });
}

function viewKlang(main) {
  const st = Sound.status();
  const groups = [...new Set(Sound.MUSIC.map((m) => m.group))];
  const ownMusic = state.customSounds.filter((c) => c.type === "musik");
  const ownFx = state.customSounds.filter((c) => c.type === "fx");
  const slider = (k) => `<label class="klein regler"><input type="range" min="0" max="1" step="0.05" data-vol="${k}" value="${Sound.getVolume(k)}"></label>`;
  main.innerHTML = `
    <section class="karte">
      <div class="kopf"><h2>Szenen</h2><button id="k-szene-neu" class="zweit mini">+ Aktuelle Szene speichern</button></div>
      <div class="knoepfe">${allScenes().map((sc, i) => `<button class="klang szene" data-szene="${i}">${esc(sc.name)}</button>`).join("")}</div>
      <p class="klein">Ein Tipp setzt Musik und Atmosphäre zusammen. Eigene Szenen: aktuelle Mischung einstellen und speichern.</p>
    </section>
    <section class="karte">
      <div class="kopf"><h2>Musik</h2>${slider("musik")}</div>
      ${groups.map((g) => `<div class="klang-gruppe"><span class="klein">${g}</span><div class="knoepfe">${Sound.MUSIC.filter((m) => m.group === g).map((m) => `<button class="klang" data-musik="${m.id}">${m.name}</button>`).join("")}</div></div>`).join("")}
      ${ownMusic.length ? `<div class="klang-gruppe"><span class="klein">Eigene</span><div class="knoepfe">${ownMusic.map((c) => `<button class="klang" data-eigen="${c.id}" data-musik="eigen:${c.id}">${esc(c.name)}</button>`).join("")}</div></div>` : ""}
      <p class="klein">Ein Tipp startet, ein zweiter Tipp stoppt. Beim Wechsel wird übergeblendet.</p>
    </section>
    <section class="karte">
      <div class="kopf"><h2>Atmosphäre</h2>${slider("atmo")}</div>
      <div class="knoepfe">${Sound.AMBIENCE.map((a) => `<button class="klang" data-atmo="${a.id}">${a.name}</button>`).join("")}</div>
      <p class="klein">Mehrere gleichzeitig möglich, z. B. Regen + Wind + Lagerfeuer. Regen und Lagerfeuer sind echte Aufnahmen, der Rest wird live im Browser erzeugt.</p>
    </section>
    <section class="karte">
      <div class="kopf"><h2>Effekte</h2>${slider("fx")}</div>
      <div class="knoepfe effekte">${Sound.EFFECTS.map((e, i) => `<button class="klang" data-fx="${e.id}">${i < 9 ? `<kbd>${i + 1}</kbd> ` : ""}${e.name}</button>`).join("")}${ownFx.map((c) => `<button class="klang" data-eigen="${c.id}">${esc(c.name)}</button>`).join("")}</div>
      <p class="klein">Tasten 1–9 spielen die ersten neun Effekte. Musik wird dabei kurz leiser.</p>
    </section>
    <section class="karte">
      <h2>Eigene Klänge</h2>
      <p class="klein">MP3, OGG, WAV oder M4A von deinem Gerät – z. B. gekaufte Tabletop-Musik. Die Dateien bleiben nur in diesem Browser (nicht im Export).</p>
      <div class="zeile">
        <select id="k-typ" class="kurz-auto"><option value="musik">als Musik (Schleife)</option><option value="fx">als Effekt (einmal)</option></select>
        <label class="datei">⬆ Dateien wählen<input type="file" id="k-datei" accept="audio/*" multiple></label>
      </div>
      ${state.customSounds.length ? `<ul class="ablage">${state.customSounds.map((c) => `<li data-id="${c.id}"><span class="klein">${c.type === "musik" ? "Musik" : "Effekt"}</span> <span class="ablage-name">${esc(c.name)}</span><button class="mini" data-act="del" title="Löschen">✕</button></li>`).join("")}</ul>` : ""}
      ${state.scenes.length ? `<h3>Eigene Szenen</h3><ul class="ablage">${state.scenes.map((sc, i) => `<li data-szene-i="${i}"><span class="ablage-name">${esc(sc.name)}</span><button class="mini" data-act="szene-del" title="Löschen">✕</button></li>`).join("")}</ul>` : ""}
    </section>
    <section class="karte klein">
      Musik: Kevin MacLeod (<a href="https://incompetech.com" target="_blank" rel="noopener">incompetech.com</a>), Lizenz <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> –
      „Master of the Feast“, „Thatched Villagers“, „Mystic Force“, „Crusade“, „Five Armies“, „Gathering Darkness“, „Lightless Dawn“, „Ice Flow“, „Space Fighter Loop“.
      Effekte und Regen/Lagerfeuer: Kenney, artisticdude, rubberduck, pagdev, kresiek-the-furry (OpenGameArt.org, CC0). Details: <a href="audio/QUELLEN.md" target="_blank">audio/QUELLEN.md</a>.
    </section>`;
  const mark = (s = Sound.status()) => {
    $$("[data-musik]", main).forEach((b) => b.classList.toggle("an", b.dataset.musik === s.music));
    $$("[data-atmo]", main).forEach((b) => b.classList.toggle("an", s.ambience.includes(b.dataset.atmo)));
  };
  mark(st);
  klangMark = mark;
  // Handler an einem neu erzeugten Element (nicht an main), sonst sammeln sich bei jedem Neuaufbau weitere an
  const wrap = document.createElement("div"); wrap.className = "klang-ansicht";
  wrap.append(...main.childNodes); main.appendChild(wrap);
  wrap.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("klang")) Sound.unlock();
    if (b.dataset.szene !== undefined) return applyScene(allScenes()[Number(b.dataset.szene)]);
    if (b.dataset.eigen) { const c = state.customSounds.find((x) => x.id === b.dataset.eigen); if (c) playCustom(c).catch((err) => toast(errMsg(err), "fehler")); }
    else if (b.dataset.musik) Sound.playMusic(b.dataset.musik);
    if (b.dataset.atmo) Sound.toggleAmbience(b.dataset.atmo);
    if (b.dataset.fx) Sound.playEffect(b.dataset.fx);
    if (b.dataset.fx || (b.dataset.eigen && !b.dataset.musik)) { b.classList.remove("blitz"); void b.offsetWidth; b.classList.add("blitz"); }
    if (b.dataset.act === "del") {
      const id = b.closest("li").dataset.id; const c = state.customSounds.find((x) => x.id === id);
      if (!confirm(`„${c.name}“ löschen?`)) return;
      if (Sound.status().music === "eigen:" + id) Sound.stopMusic();
      state.customSounds = state.customSounds.filter((x) => x.id !== id);
      state.scenes = state.scenes.map((sc) => (sc.music === "eigen:" + id ? { ...sc, music: null } : sc));
      await kv.del("audio:" + id); save(); route();
    }
    if (b.dataset.act === "szene-del") { state.scenes.splice(Number(b.closest("li").dataset.szeneI), 1); save(); route(); }
  });
  $("#k-szene-neu").onclick = () => {
    const s = Sound.status();
    if (!s.playing) return toast("Erst Musik und/oder Atmosphäre einschalten, dann speichern.", "warn");
    const name = prompt("Name der Szene:", "Meine Szene");
    if (!name?.trim()) return;
    state.scenes.push({ name: "" + name.trim(), music: s.music, ambience: s.ambience }); save(); route();
  };
  $("#k-datei").onchange = async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    const type = $("#k-typ").value;
    for (const f of files) {
      const id = uid();
      await kv.set("audio:" + id, f);
      state.customSounds.push({ id, name: f.name.replace(/\.[^.]+$/, "").slice(0, 40), type });
    }
    save(); toast(`${files.length} Klang${files.length > 1 ? "dateien" : "datei"} hinzugefügt.`); route();
  };
  $$("[data-vol]", main).forEach((r) => (r.oninput = () => Sound.setVolume(r.dataset.vol, Number(r.value))));
}
let klangMark = null;
document.addEventListener("keydown", (e) => {
  if (location.hash !== "#klang" || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const n = Number(e.key);
  if (n >= 1 && n <= 9 && Sound.EFFECTS[n - 1]) { e.preventDefault(); $(`[data-fx="${Sound.EFFECTS[n - 1].id}"]`)?.click(); }
});
Sound.onChange((s) => {
  $("#ton-aus").hidden = !s.playing;
  if (location.hash === "#klang") klangMark?.(s);
});
Sound.setErrorHandler((e) => {
  if (e?.name === "NotAllowedError") toast("Der Browser hat den Ton blockiert – einmal auf Klangkulisse tippen und dort starten.", "warn");
  else toast("Klang konnte nicht abgespielt werden: " + errMsg(e), "fehler");
});

// ======================================================================
// Ansicht: Spieleransicht (zweites Gerät / zweiter Bildschirm)
// ======================================================================
/** Szene an die Spieler schicken; startet die Spieleransicht bei Bedarf. */
async function shareScene(scene, label = "") {
  const wasActive = Share.status().active;
  if (!wasActive) await Share.start();
  Share.show(scene);
  toast(wasActive ? `${label || "Gezeigt"} – die Spieler sehen es jetzt.` : `Spieleransicht gestartet. Spieler verbinden sich über „Spieleransicht“ (Link/QR-Code).`);
}

const SCENE_NAMES = { leer: "Leerer Bildschirm", bild: "Bild/Handout", karte: "Karte", text: "Text", initiative: "Initiative" };

/** Initiative für Spieler: Helden mit LP, Gegner nur mit grobem Zustand. */
function initiativeScene() {
  const cb = state.combat;
  const condition = (x) => {
    const lp = Number(x.lp), max = Number(x.max);
    if (x.lp === "" || isNaN(lp)) return "";
    if (lp <= 0) return "kampfunfähig";
    if (!max || lp >= max) return "unverletzt";
    return lp <= max / 3 ? "schwer verletzt" : "angeschlagen";
  };
  return {
    kind: "initiative", round: cb.round,
    list: cb.list.map((x, i) => ({ name: x.name, current: i === cb.turn, gegner: !!x.gegner, zustand: x.zustand || "", status: x.gegner ? condition(x) : (condition(x) === "kampfunfähig" ? "kampfunfähig" : ""), lp: x.gegner ? null : x.lp, max: x.gegner ? null : x.max })),
  };
}
function shareInitiativeIfShown() {
  if (Share.status().active && Share.current().kind === "initiative") Share.show(initiativeScene());
}

function viewTeilen(main) {
  const st = Share.status();
  if (!st.active) {
    main.innerHTML = `
      <section class="karte">
        <h2>Spieleransicht</h2>
        <p>Zeig den Spielern Karten (mit Nebel des Krieges), Handouts, Vorlesetexte und die Initiative-Reihenfolge – auf ihren Handys, einem Tablet in der Tischmitte oder einem zweiten Bildschirm.</p>
        <ul class="klein">
          <li>Die Spieler sehen <b>nur, was du mit „Zeigen“ freigibst</b> – nie Gedächtnis, Notizen oder Gegnerwerte.</li>
          <li>Andere Geräte verbinden sich verschlüsselt per WebRTC. Für den Verbindungsaufbau wird der kostenlose PeerJS-Server benutzt; die Inhalte gehen direkt von Gerät zu Gerät oder – wenn das im Netzwerk nicht klappt – verschlüsselt über einen Weiterleitungsserver von PeerJS. <a href="impressum.html">Datenschutz</a></li>
          <li>Ein zweites Fenster im selben Browser (z. B. für den Beamer) funktioniert auch ohne Internet.</li>
        </ul>
        <button id="t-start">▶ Spieleransicht starten</button>
      </section>`;
    $("#t-start").onclick = async () => { await Share.start(); route(); };
    return;
  }
  const qr = qrcode(0, "M"); qr.addData(st.link); qr.make();
  const netText = { online: "bereit für andere Geräte", verbinde: "verbinde mit dem Verbindungsserver …", offline: "andere Geräte gerade nicht möglich (kein Internet?) – Fenster auf diesem Gerät gehen trotzdem", aus: "" }[st.net] || st.net;
  main.innerHTML = `
    <div class="teilen-layout">
      <section class="karte">
        <div class="kopf"><h2>Spieleransicht läuft</h2><button id="t-stop" class="zweit">■ Beenden</button></div>
        <div class="qr">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
        <p class="klein">Spieler scannen den Code oder öffnen den Link:</p>
        <div class="zeile"><input id="t-link" value="${esc(st.link)}" readonly><button id="t-kopie" class="zweit">⧉ Kopieren</button></div>
        <div class="zeile"><button id="t-fenster" class="zweit">Fenster auf diesem Gerät öffnen</button><button id="t-neu" class="zweit mini">Neuer Code</button></div>
        <p class="klein" id="t-status"></p>
      </section>
      <section class="karte">
        <h2>Gerade sichtbar</h2>
        <p id="t-szene" class="stat"></p>
        <div class="zeile"><button id="t-leer" class="zweit">⬛ Bildschirm leeren</button><button id="t-ini" class="zweit">Initiative zeigen</button></div>
        <label>Text zeigen (z. B. Vorlesetext, Rätsel, Brief)
          <textarea id="t-text" rows="5" placeholder="**Überschrift** und Text – Markdown geht."></textarea></label>
        <button id="t-text-los">Text zeigen</button>
        <p class="klein">Karten, Handouts und Antworten des Assistenten zeigst du direkt dort mit „Zeigen“.</p>
      </section>
    </div>`;
  const upd = (s = Share.status()) => {
    if (!$("#t-status")) return;
    $("#t-status").textContent = `${netText && s.net === st.net ? netText : ({ online: "bereit für andere Geräte", verbinde: "verbinde …", offline: "andere Geräte gerade nicht möglich" }[s.net] || "")} · ${s.players} Gerät${s.players === 1 ? "" : "e"} verbunden`;
    const sc = s.scene;
    $("#t-szene").textContent = `${SCENE_NAMES[sc.kind] || sc.kind}${sc.title ? `: ${sc.title}` : ""}`;
  };
  upd(); teilenUpd = upd;
  $("#t-stop").onclick = () => { if (confirm("Spieleransicht beenden? Die Spieler sehen dann nichts mehr.")) { Share.stop(); route(); } };
  $("#t-kopie").onclick = () => { navigator.clipboard?.writeText(st.link); toast("Link kopiert."); };
  $("#t-fenster").onclick = () => window.open(st.link, "meisterschirm-spieler");
  $("#t-neu").onclick = async () => { if (confirm("Neuen Code erzeugen? Der alte Link funktioniert dann nicht mehr.")) { await Share.newCode(); route(); } };
  $("#t-leer").onclick = () => Share.show({ kind: "leer" });
  $("#t-ini").onclick = () => shareScene(initiativeScene(), "Initiative");
  $("#t-text-los").onclick = () => { const t = $("#t-text").value.trim(); if (t) shareScene({ kind: "text", text: t }, "Text"); };
}
let teilenUpd = null;
Share.onStatus((s) => { if (location.hash === "#teilen") teilenUpd?.(s); });

// ======================================================================
// Designs
// ======================================================================
const DESIGNS = { fantasy: "#2b1d14", lovecraft: "#0b110f", scifi: "#040a12" };
function applyDesign(name) {
  if (!DESIGNS[name]) name = "fantasy";
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", DESIGNS[name]);
  const d = $("#design"); if (d) d.value = name;
  try { localStorage.setItem("ms-design", name); } catch {}
}

// ======================================================================
// Start
// ======================================================================
await loadState();
migrateGlossary();
Camp.ensureCampaigns();
if (!state.settings.modus) { state.settings.modus = state.settings.apiKey || state.campaign.entities.length || state.log.length || state.docs.length ? "profi" : "einsteiger"; save(); }
applyDesign(state.settings.design || document.documentElement.dataset.theme);
$("#ton-aus").onclick = () => Sound.stopAll();
let costsView = null;
// Kosten und Guthaben stehen nur in den Einstellungen; bei knappem Guthaben kommt ein kurzer Hinweis.
const showCostChip = (k = Costs.summary()) => {
  if (location.hash === "#einstellungen") costsView?.(k);
  if (Costs.shouldWarn()) toast(`Guthaben fast aufgebraucht (geschätzt ${Costs.usd(k.left)}). Aufladen in den Einstellungen → Kosten & Guthaben.`, "warn");
};
Costs.onCost(showCostChip);
showCostChip();
renderNav();
window.addEventListener("hashchange", route);
document.addEventListener("change", (e) => { if (e.target.id === "design") { state.settings.design = e.target.value; save(); applyDesign(e.target.value); Share.setDesign(e.target.value); } });
$("#menue").onclick = () => document.body.classList.toggle("nav-offen");
// „KI fragen“ als Fenster auf jeder Seite (außer Live-Modus und der Seite selbst); beim Öffnen immer leer
function schubladeAuf() { const sch = $("#ki-schublade"); sch.hidden = false; document.body.classList.add("ki-offen"); viewAssistent($("#ki-schublade-inhalt")); $("#a-text")?.focus(); }
function schubladeZu() { const sch = $("#ki-schublade"); if (!sch || sch.hidden) return; sch.hidden = true; document.body.classList.remove("ki-offen"); $("#ki-schublade-inhalt").innerHTML = ""; }
$("#ki-knopf").onclick = () => ($("#ki-schublade").hidden ? schubladeAuf() : schubladeZu());
$("#ki-zu").onclick = schubladeZu;
$("#ki-knopf").hidden = ["#assistent", "#live"].includes(location.hash);
// Menü am Handy schließt, wenn man daneben tippt (oder Esc drückt)
document.addEventListener("click", (e) => { if (document.body.classList.contains("nav-offen") && !e.composedPath().some((n) => n.id === "nav" || n.id === "menue")) document.body.classList.remove("nav-offen"); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { document.body.classList.remove("nav-offen"); schubladeZu(); } });
route();
announceUpdate();
Share.onXCard(() => toast("X-Card: Jemand am Tisch möchte die aktuelle Szene nicht weiterspielen. Bitte überspringen oder ändern – ohne nachzufragen, wer.", "warn", 12000));
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
