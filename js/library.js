// Bibliothek: Regelwerke und Gamebooks einlesen, in Abschnitte zerlegen, lokal durchsuchen (BM25).
import { chunks, kv, state, save, saveNow, uid } from "./store.js";
import { costOf } from "./costs.js";
import * as Camp from "./campaigns.js";
import { readPages, READ_MODEL } from "./ai.js";
import { systemAusText } from "./systeme.js";

/** Rollen von Dokumenten. Regeln sind die, aus denen die KI Regeln mit Seitenzahl zitiert. */
export const KINDS = { regelwerk: "Grundregelwerk", erweiterung: "Erweiterung / Monsterbuch", hausregeln: "Hausregeln", setting: "Weltbeschreibung", gamebook: "Abenteuer / Modul", referenz: "Tabellen / Sheets", spieler: "Spielermaterial", sonstiges: "Sonstiges" };
export const RULE_KINDS = ["regelwerk", "erweiterung", "hausregeln"];


const PDFJS = new URL("../vendor/pdf.min.mjs", import.meta.url).href;
const PDFJS_WORKER = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
let pdfjs;
async function loadPdfJs() {
  if (!pdfjs) {
    pdfjs = await import(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  }
  return pdfjs;
}

/** Liest eine Datei und liefert Seiten: [{page, text}] */
export async function extractPages(file, onProgress) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    const lib = await loadPdfJs();
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      let text = "";
      let lastY;
      for (const it of tc.items) {
        if (!("str" in it)) continue;
        const y = it.transform?.[5];
        if (lastY !== undefined && Math.abs(y - lastY) > 2) text += "\n";
        text += it.str + (it.hasEOL ? "\n" : "");
        lastY = y;
      }
      pages.push({ page: i, text: cleanup(text) });
      onProgress?.(i, pdf.numPages);
    }
    return pages;
  }
  // Text, Markdown, HTML: in „Seiten" zu je ~3000 Zeichen teilen
  let text = await file.text();
  if (name.endsWith(".html") || name.endsWith(".htm")) {
    text = new DOMParser().parseFromString(text, "text/html").body.innerText;
  }
  const pages = [];
  const size = 3000;
  for (let i = 0, p = 1; i < text.length; i += size, p++) pages.push({ page: p, text: cleanup(text.slice(i, i + size)) });
  onProgress?.(1, 1);
  return pages;
}

function cleanup(t) {
  return t.replace(/-\n(\p{Ll})/gu, "$1").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** Zerlegt Seiten in überlappende Abschnitte von ~1200 Zeichen. */
function makeChunks(docId, docName, pages) {
  const out = [];
  let n = 0;
  for (const { page, text } of pages) {
    n = 0;
    if (!text) continue;
    const paras = text.split(/\n\s*\n|\n(?=[A-ZÄÖÜ0-9][^\n]{0,60}\n)/);
    let buf = "";
    const flush = () => {
      // Nummer = Seite*1000 + laufende Nummer: bleibt sortiert, auch wenn Seiten später nachgelesen werden
      if (buf.trim().length > 20) out.push({ id: `${docId}:${page * 1000 + n++}`, doc: docId, docName, page, text: buf.trim() });
      buf = "";
    };
    for (const p of paras) {
      if ((buf + p).length > 1200) flush();
      buf += (buf ? "\n" : "") + p;
    }
    flush();
  }
  return out;
}

const MIN_TEXT = 40; // Seiten mit weniger Zeichen gelten als ohne Text (Scan, Illustration, leer)

/**
 * Liest ein Dokument ein. Ist es ein eingescanntes PDF (zu viele Seiten ohne Textebene), wird es trotzdem angelegt:
 * die Seiten mit Text sind sofort durchsuchbar, der Rest wartet auf „Seiten per KI lesen“ (readScan).
 * Das Original bleibt dafür in der Datenbank (kv „scan:<id>“), bis alles gelesen ist.
 */
export async function importFile(file, kind, onProgress) {
  const pages = await extractPages(file, onProgress);
  const isPdf = file.name.toLowerCase().endsWith(".pdf");
  const empty = isPdf ? pages.filter((p) => p.text.length < MIN_TEXT).map((p) => p.page) : [];
  const scan = isPdf && empty.length && (empty.length === pages.length || empty.length / pages.length > 0.3) ? empty : [];
  const id = uid(), name = file.name.replace(/\.[^.]+$/, "");
  const list = makeChunks(id, name, scan.length ? pages.filter((p) => p.text.length >= MIN_TEXT) : pages);
  if (!list.length && !scan.length) throw new Error("Aus der Datei konnte kein Text gelesen werden.");
  if (list.length) await chunks.putMany(list);
  const doc = { id, name, kind, pages: pages.length, chunks: list.length, added: Date.now() };
  // Zu welchem Regelwerk gehört das Buch? Aus Name und Anfang erkennen; unsicher bleibt leer und lässt sich in der Liste wählen
  doc.system = systemAusText(name + " " + (scan.length ? pages : pages.slice(0, 40)).map((p) => p.text).join(" ").slice(0, 60000));
  if (scan.length) { doc.scan = { total: scan.length, pending: scan, failed: [] }; await kv.set("scan:" + id, new Blob([await file.arrayBuffer()], { type: "application/pdf" })); } // echte Kopie, kein Verweis auf die Datei des Browsers
  state.docs.push(doc);
  await saveNow(); // sofort, damit Buch und Scan-Original zusammen gespeichert sind
  invalidateIndex();
  return { id, pages: pages.length, chunks: list.length, scan: scan.length, system: doc.system };
}

// ---------- Eingescannte Bücher per KI lesen ----------
const SCAN_TOKENS = { in: 3000, out: 800 }; // je Seite (Bild ca. 1270×1800 px, wortreiche Seite)
/** Geschätzte Kosten in USD für n Seiten. */
export const scanEstimate = (n) => costOf(READ_MODEL, { input_tokens: n * SCAN_TOKENS.in, output_tokens: n * SCAN_TOKENS.out });
export const scanDone = (d) => (d.scan ? d.scan.total - d.scan.pending.length - d.scan.failed.length : 0);

async function renderPageCanvas(pdf, n, edge) {
  const page = await pdf.getPage(n);
  const v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(4, edge / Math.max(v1.width, v1.height)) }); // lange Kante ca. edge px
  const cv = document.createElement("canvas");
  cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  await page.render({ canvasContext: cv.getContext("2d"), canvas: cv, viewport: vp }).promise;
  page.cleanup();
  return cv;
}
async function renderPageJpeg(pdf, n) {
  const cv = await renderPageCanvas(pdf, n, 1800);
  const data = cv.toDataURL("image/jpeg", 0.82).split(",")[1];
  cv.width = cv.height = 0;
  return data;
}

// ---------- Eingescannte Bücher auf dem Gerät lesen (Tesseract, kostenlos, ohne Internet) ----------
const TESS = new URL("../vendor/tesseract/", import.meta.url).href;
export const OCR_SPRACHEN = { deu: "Deutsch", eng: "Englisch", "deu+eng": "Deutsch und Englisch" };
let tessMod;
async function ocrWorker(lang, logger) {
  tessMod ||= await import(TESS + "tesseract.esm.min.js");
  const createWorker = tessMod.createWorker || tessMod.default?.createWorker;
  // Alles liegt im Ordner vendor/tesseract: Programm, Rechenkern und Sprachdaten – nichts wird aus dem Netz geladen
  return createWorker(lang, 1, { workerPath: TESS + "worker.min.js", corePath: TESS.replace(/\/$/, ""), langPath: TESS + "lang", gzip: false, workerBlobURL: false, logger });
}

/** Retry: fehlgeschlagene Seiten wieder in die Warteschlange. */
export function retryFailed(id) {
  const d = state.docs.find((x) => x.id === id);
  if (d?.scan) { d.scan.pending.push(...d.scan.failed); d.scan.pending.sort((a, b) => a - b); d.scan.failed = []; save(); }
}

/**
 * Liest ausstehende Seiten per KI. limit>0: nur eine Probe mit so vielen Seiten (aus dem vorderen Drittel).
 * Fortschritt wird nach jedem Stapel gespeichert; Abbruch über signal. Gibt die gelesenen Texte zurück.
 */
export async function readScan(id, { limit = 0, onProgress, signal, engine = "ki", lang = "deu" } = {}) {
  const doc = state.docs.find((d) => d.id === id);
  if (!doc?.scan) return { read: 0, failed: 0, texts: [] };
  const blob = await kv.get("scan:" + id);
  if (!blob) throw new Error("Die Original-Datei dieses Buches fehlt. Bitte das Buch entfernen und neu laden.");
  const lib = await loadPdfJs();
  const pdf = await lib.getDocument({ data: await blob.arrayBuffer() }).promise;
  let todo = doc.scan.pending.slice();
  if (limit) { const s = Math.floor(todo.length * 0.3); todo = todo.slice(s, s + limit); }
  if (engine === "lokal") return readScanLokal(doc, pdf, todo, { onProgress, signal, lang });
  const batches = [];
  for (let i = 0; i < todo.length; i += 3) batches.push(todo.slice(i, i + 3));
  const texts = [];
  let next = 0, read = 0, failed = 0, fatal = null;
  const worker = async () => {
    while (next < batches.length && !signal?.aborted && !fatal) {
      const nrs = batches[next++];
      try {
        const images = [];
        for (const n of nrs) images.push({ page: n, data: await renderPageJpeg(pdf, n) });
        const res = await readPages({ images, signal });
        const fresh = [];
        // Antwort abgeschnitten (max_tokens): die letzte Seite ist unvollständig, nachfolgende fehlen – beide bleiben in der Warteschlange.
        // Bei nur einer Seite wird der Text genommen, wie er ist (sonst käme sie nie durch).
        const cut = res.truncated && nrs.length > 1;
        const lastPresent = nrs.filter((n) => res.pages[n] !== undefined).at(-1);
        for (const n of nrs) {
          const t = res.pages[n];
          if (cut && (t === undefined || n === lastPresent)) continue;
          doc.scan.pending = doc.scan.pending.filter((x) => x !== n);
          if (t === undefined) { doc.scan.failed.push(n); failed++; continue; } // abgelehnt oder fehlt in der Antwort
          if (t.length >= 5) { fresh.push(...makeChunks(id, doc.name, [{ page: n, text: cleanup(t) }])); texts.push({ page: n, text: t }); }
          read++;
        }
        if (fresh.length) { await chunks.putMany(fresh); doc.chunks += fresh.length; }
        await saveNow(); invalidateIndex(); // Fortschritt sofort sichern: Pausieren und Neuladen verlieren nichts
        onProgress?.({ done: scanDone(doc), total: doc.scan.total, failed: doc.scan.failed.length });
      } catch (e) {
        if (signal?.aborted) return;
        fatal = e; // Netz-/Schlüsselfehler: nichts als „fehlgeschlagen“ markieren, später fortsetzen
      }
    }
  };
  await Promise.all([worker(), worker()]);
  pdf.destroy?.();
  if (!doc.scan.pending.length && !doc.scan.failed.length) { doc.scan = null; doc.scanned = true; await kv.del("scan:" + id); save(); }
  if (fatal) throw fatal;
  return { read, failed, texts: texts.sort((a, b) => a.page - b.page) };
}

/** Seite für Seite mit Tesseract lesen. Fortschritt wird nach jeder Seite gespeichert; Abbruch über signal (nach der laufenden Seite). */
async function readScanLokal(doc, pdf, todo, { onProgress, signal, lang }) {
  const id = doc.id, texts = [];
  let read = 0, failed = 0, worker = null;
  try {
    worker = await ocrWorker(lang, (m) => onProgress?.({ status: m.status, anteil: m.progress, done: scanDone(doc), total: doc.scan.total, failed: doc.scan.failed.length }));
    for (const n of todo) {
      if (signal?.aborted) break;
      let t = "";
      try {
        const cv = await renderPageCanvas(pdf, n, 2400);
        t = (await worker.recognize(cv)).data.text || "";
        cv.width = cv.height = 0;
      } catch { doc.scan.pending = doc.scan.pending.filter((x) => x !== n); doc.scan.failed.push(n); failed++; continue; }
      doc.scan.pending = doc.scan.pending.filter((x) => x !== n);
      const clean = cleanup(t);
      if (clean.length >= 5) { const fresh = makeChunks(id, doc.name, [{ page: n, text: clean }]); await chunks.putMany(fresh); doc.chunks += fresh.length; texts.push({ page: n, text: clean }); }
      read++;
      await saveNow(); invalidateIndex();
      onProgress?.({ done: scanDone(doc), total: doc.scan.total, failed: doc.scan.failed.length });
    }
  } finally { await worker?.terminate().catch(() => {}); pdf.destroy?.(); }
  if (!doc.scan.pending.length && !doc.scan.failed.length) { doc.scan = null; doc.scanned = true; await kv.del("scan:" + id); save(); }
  return { read, failed, texts: texts.sort((a, b) => a.page - b.page) };
}

export async function removeDoc(id) {
  await chunks.deleteDoc(id);
  await kv.del("scan:" + id);
  for (const c of [state.campaign]) c.docIds = (c.docIds || []).filter((x) => x !== id);
  state.docs = state.docs.filter((d) => d.id !== id);
  save();
  invalidateIndex();
}

export async function docText(id) {
  const list = await chunks.byDoc(id);
  list.sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  return list;
}

// ---------- Suche (BM25) ----------
const STOP = new Set(
  "der die das und oder ein eine einer eines einem einen ist sind war im in am an auf mit von zu zum zur für den dem des nicht wie was wer wo wenn dann als auch es sie er wir ihr ich du man kann darf muss soll the a an of to and or in on is are for with by be as at it this that from if not".split(" ")
);
export function tokenize(t) {
  return (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}
function stem(w) {
  // sehr einfacher Stemmer für Deutsch/Englisch
  return w.replace(/(ungen|ung|en|er|es|e|n|s)$/u, "").slice(0, 12) || w;
}

let index = null;
function invalidateIndex() {
  index = null;
}
async function buildIndex() {
  const all = await chunks.all();
  const df = new Map();
  const docs = all.map((c) => {
    const toks = tokenize(c.text);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { c, tf, len: toks.length };
  });
  const avg = docs.reduce((s, d) => s + d.len, 0) / Math.max(1, docs.length);
  index = { docs, df, avg, N: docs.length };
  return index;
}

// ---------- Suchbereich der Kampagne ----------
/** IDs der Dokumente, in denen gesucht wird – oder null = ganze Bibliothek (nichts verknüpft oder „ganze Bibliothek“ gewählt). */
export function scopeIds() {
  const c = state.campaign;
  if (c.docAll) return null;
  const linked = [...(c.docIds || []), ...(Camp.currentAdv()?.docIds || [])]; // Bücher der Kampagne + des aktuellen Abenteuers
  const ids = [...new Set(linked)].filter((id) => state.docs.some((d) => d.id === id));
  return ids.length ? ids : null;
}
/** Die Dokumente im Suchbereich. */
export const scopeDocs = () => { const ids = scopeIds(); return ids ? state.docs.filter((d) => ids.includes(d.id)) : state.docs; };
/** Suche im Suchbereich der Kampagne, optional nur bestimmte Rollen (kinds). */
export async function scopedSearch(query, { k = 8, kinds = null } = {}) {
  let ids = scopeIds();
  if (kinds) {
    ids = (ids ?? state.docs.map((d) => d.id)).filter((id) => kinds.includes(state.docs.find((d) => d.id === id)?.kind));
    if (!ids.length) return []; // ein leeres docIds würde sonst alles herausfiltern
  }
  return search(query, { k, docIds: ids });
}

/** Liefert die besten Abschnitte für eine Anfrage. */
export async function search(query, { k = 8, docIds = null } = {}) {
  if (!state.docs.length) return [];
  const idx = index || (await buildIndex());
  const q = [...new Set(tokenize(query))];
  if (!q.length) return [];
  const k1 = 1.4, b = 0.75;
  const scored = [];
  for (const d of idx.docs) {
    if (docIds && !docIds.includes(d.c.doc)) continue;
    let s = 0;
    for (const t of q) {
      const f = d.tf.get(t);
      if (!f) continue;
      const n = idx.df.get(t);
      const idf = Math.log(1 + (idx.N - n + 0.5) / (n + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / idx.avg)));
    }
    if (s > 0) scored.push({ s, c: d.c });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, k).map((x) => x.c);
}

/** Formatiert Fundstellen als Kontext für Claude. */
export function formatExcerpts(list) {
  if (!list.length) return "";
  return (
    "AUSZÜGE AUS DER BIBLIOTHEK (nur diese gelten als Regeltext):\n" +
    list.map((c) => `<auszug quelle="${c.docName}" seite="${c.page}">\n${c.text}\n</auszug>`).join("\n")
  );
}
