// Glossare pro Regelsystem: feste Begriffe für Übersetzung, Assistent und KI-Spielleitung.
import { state, save, uid } from "./store.js";

/** Neues Glossar anlegen und aktiv setzen. */
export function createGlossary(name, entries = []) {
  const g = { id: uid(), name: name || "Neues System", entries };
  state.glossaries.push(g);
  state.activeGlossary = g.id;
  save();
  return g;
}

export function activeGlossary() {
  return state.glossaries.find((g) => g.id === state.activeGlossary) || null;
}

const norm = (s) => String(s ?? "").trim().toLowerCase();

/**
 * Liest Begriffe aus Text. Versteht pro Zeile „Original = Übersetzung (Notiz)“,
 * „Original → Übersetzung“, CSV mit ; oder , und Tabulator-getrennte Spalten.
 * Eine Kopfzeile (Original;Übersetzung…) wird übersprungen.
 */
export function parseEntries(text) {
  const out = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    let parts;
    if (/\s(=|→|->)\s|^[^=]+=[^=]+$/.test(line)) parts = line.split(/\s*(?:=|→|->)\s*/);
    else if (line.includes("\t")) parts = line.split("\t");
    else if (line.includes(";")) parts = splitCSV(line, ";");
    else if (line.includes(",")) parts = splitCSV(line, ",");
    else continue;
    let [orig, ueb = "", ...rest] = parts.map((p) => p.trim());
    let notiz = rest.join(" ").trim();
    const m = ueb.match(/^(.*?)\s*\((.+)\)\s*$/);
    if (m && !notiz) { ueb = m[1]; notiz = m[2]; }
    if (!orig || !ueb) continue;
    if (/^original$/i.test(orig) && /^übersetzung$/i.test(ueb)) continue;
    out.push({ orig, ueb, notiz });
  }
  return out;
}

function splitCSV(line, sep) {
  const cells = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { cells.push(cur); cur = ""; }
    else cur += ch;
  }
  cells.push(cur);
  return cells;
}

/** Fügt Einträge hinzu; bestehende Originale werden aktualisiert statt doppelt angelegt. */
export function mergeEntries(g, entries) {
  let neu = 0, geaendert = 0;
  for (const e of entries) {
    const hit = g.entries.find((x) => norm(x.orig) === norm(e.orig));
    if (hit) {
      if (hit.ueb !== e.ueb || (e.notiz && hit.notiz !== e.notiz)) { hit.ueb = e.ueb; if (e.notiz) hit.notiz = e.notiz; geaendert++; }
    } else { g.entries.push({ orig: e.orig, ueb: e.ueb, notiz: e.notiz || "" }); neu++; }
  }
  save();
  return { neu, geaendert };
}

export function toCSV(g) {
  const cell = (s) => (/[;"\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s ?? ""));
  return "﻿Original;Übersetzung;Notiz\n" + g.entries.map((e) => [e.orig, e.ueb, e.notiz].map(cell).join(";")).join("\n");
}

/** Glossar als Prompt-Text. maxChars begrenzt die Länge (für den allgemeinen Systemprompt). */
export function glossaryPrompt(g = activeGlossary(), { maxChars = Infinity } = {}) {
  if (!g || !g.entries.length) return "";
  let out = "";
  let n = 0;
  for (const e of g.entries) {
    const line = `${e.orig} = ${e.ueb}${e.notiz ? ` (${e.notiz})` : ""}\n`;
    if (out.length + line.length > maxChars) break;
    out += line; n++;
  }
  const rest = g.entries.length - n;
  return `GLOSSAR „${g.name}“ (feste Begriffe, Original = Übersetzung):\n${out}${rest > 0 ? `… und ${rest} weitere Begriffe.\n` : ""}`;
}

/** Übernimmt das alte Einzel-Glossar (Textfeld) einmalig als Glossar „Allgemein“. */
export function migrateGlossary() {
  if (!Array.isArray(state.glossaries)) state.glossaries = [];
  if (state.glossary?.trim()) {
    const entries = parseEntries(state.glossary);
    if (entries.length) createGlossary("Allgemein", entries);
    state.glossary = "";
    save();
  }
  if (state.activeGlossary && !activeGlossary()) state.activeGlossary = state.glossaries[0]?.id || "";
}
