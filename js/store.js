// Lokale Datenhaltung: kleine Zustände in einem Objekt, große Daten (Buchabschnitte) in IndexedDB.
const DB_NAME = "meisterschirm";
const DB_VERSION = 1;
let dbPromise;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
        if (!d.objectStoreNames.contains("chunks")) {
          const s = d.createObjectStore("chunks", { keyPath: "id" });
          s.createIndex("doc", "doc");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx(store, mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const t = d.transaction(store, mode);
        const s = t.objectStore(store);
        let result;
        Promise.resolve(fn(s)).then((r) => (result = r));
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
      })
  );
}

function reqP(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const kv = {
  get: (k) => db().then((d) => reqP(d.transaction("kv").objectStore("kv").get(k))),
  set: (k, v) => tx("kv", "readwrite", (s) => s.put(v, k)),
  del: (k) => tx("kv", "readwrite", (s) => s.delete(k)),
};

export const chunks = {
  putMany: (list) => tx("chunks", "readwrite", (s) => list.forEach((c) => s.put(c))),
  all: () => db().then((d) => reqP(d.transaction("chunks").objectStore("chunks").getAll())),
  byDoc: (docId) =>
    db().then((d) => reqP(d.transaction("chunks").objectStore("chunks").index("doc").getAll(docId))),
  deleteDoc: async (docId) => {
    const list = await chunks.byDoc(docId);
    await tx("chunks", "readwrite", (s) => list.forEach((c) => s.delete(c.id)));
  },
  clear: () => tx("chunks", "readwrite", (s) => s.clear()),
};

// Zentraler App-Zustand (klein genug für ein Objekt)
/** Voreinstellung für neue Nutzer (ausgewogen und günstiger). Wer schon ein Modell gespeichert hat, behält es. */
export const STANDARD_MODELL = "claude-sonnet-5-5";
export const defaultState = () => ({
  settings: { apiKey: "", model: STANDARD_MODELL, effort: "medium", language: "Deutsch", system: "", design: "", modus: "", provider: "claude", compat: { preset: "openrouter", keys: {}, models: {}, baseUrls: {} } },
  // Aktive Kampagne. Alles, was in campaigns.js unter BOUND steht, gehört zu ihr; die übrigen liegen in kv "kampagne:<id>".
  campaign: { id: "", name: "Meine Kampagne", pitch: "", tone: "", system: "", systemName: "", entities: [], notes: "", played: [], current: 0, created: 0, lastPlayed: 0, extraSessions: [], safety: { lines: "", veils: "" }, prep8: {}, docIds: [], docAll: false, adventures: [], advActive: "" },
  campaigns: [], // Übersicht aller Kampagnen {id, name, tone, created, lastPlayed, played, total}

  docs: [], // {id, name, kind: 'regelwerk'|'gamebook'|'sonstiges', pages, chunks, added}
  chat: [], // {role, content}
  log: [], // {id, session, text, ts}
  summaries: [], // {session, text}
  characters: [], // {id, name, data:{...}}
  sheetTemplate: null, // {system, sections:[{title, fields:[{key,label,type}]}]}
  combat: { round: 1, turn: 0, list: [] },
  glossary: "", // altes Einzel-Glossar (wird beim Start nach glossaries übernommen)
  glossaries: [], // {id, name, entries:[{orig, ueb, notiz}]}
  activeGlossary: "",
  gm: [], // KI-Spielleitung-Verlauf
  maps: [], // gespeicherte Kartenparameter
  handouts: [], // {id, kind, seed, data:{kopf,titel,…}, ts}
  customSounds: [], // {id, name, type:'musik'|'fx'} – Datei als Blob in kv "audio:<id>"
  scenes: [], // eigene Klang-Szenen {name, music, ambience:[]}
  gmKlang: true, // KI-Spielleitung steuert die Klangkulisse
  oracle: null, // Orakel: Kampagnen-Ausarbeitung in Stufen (siehe oracle.js)
  costs: { total: 0, calls: 0, days: {}, models: {}, balance: null, warnAt: 2 }, // Kostenzähler (USD), siehe costs.js
});

export let state = defaultState();

export async function loadState() {
  const saved = await kv.get("state");
  if (saved) state = deepMerge(defaultState(), saved);
  return state;
}

let saveTimer, wiped = false;
export function save() {
  if (wiped) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => kv.set("state", state), 250);
}

/** Komplett zurücksetzen: ganze Datenbank, lokale Einstellungen und Offline-Speicher dieses Geräts löschen. */
export async function wipeAll() {
  wiped = true;
  clearTimeout(saveTimer);
  try { (await db()).close(); } catch {}
  dbPromise = null;
  await new Promise((res) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  try { localStorage.clear(); sessionStorage.clear(); } catch {}
  try { if (self.caches) for (const k of await caches.keys()) await caches.delete(k); } catch {}
}

/** Sofort speichern (z. B. vor einem Kampagnenwechsel). */
export function saveNow() {
  clearTimeout(saveTimer);
  return kv.set("state", state);
}

export function replaceState(s) {
  state = deepMerge(defaultState(), s);
  return kv.set("state", state);
}

export function deepMerge(base, extra) {
  for (const k of Object.keys(extra || {})) {
    if (base[k] && typeof base[k] === "object" && !Array.isArray(base[k]) && extra[k] && typeof extra[k] === "object" && !Array.isArray(extra[k])) {
      base[k] = deepMerge(base[k], extra[k]);
    } else {
      base[k] = extra[k];
    }
  }
  return base;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
