// Bibliothek: Regelwerke und Gamebooks einlesen, in Abschnitte zerlegen, lokal durchsuchen (BM25).
import { chunks, state, save, uid } from "./store.js";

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
    if (!text) continue;
    const paras = text.split(/\n\s*\n|\n(?=[A-ZÄÖÜ0-9][^\n]{0,60}\n)/);
    let buf = "";
    const flush = () => {
      if (buf.trim().length > 20) out.push({ id: `${docId}:${n++}`, doc: docId, docName, page, text: buf.trim() });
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

export async function importFile(file, kind, onProgress) {
  const pages = await extractPages(file, onProgress);
  const id = uid();
  const list = makeChunks(id, file.name.replace(/\.[^.]+$/, ""), pages);
  if (!list.length) throw new Error("Aus der Datei konnte kein Text gelesen werden (eingescanntes PDF ohne Texterkennung?).");
  await chunks.putMany(list);
  state.docs.push({ id, name: file.name.replace(/\.[^.]+$/, ""), kind, pages: pages.length, chunks: list.length, added: Date.now() });
  save();
  invalidateIndex();
  return { id, pages: pages.length, chunks: list.length };
}

export async function removeDoc(id) {
  await chunks.deleteDoc(id);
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
