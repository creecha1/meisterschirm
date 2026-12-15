// Einmalige Kurzanalyse eines Regelwerks für die Charakter-Werkstatt.
// Die Spielleitung lädt das Regelwerk (und, falls vorhanden, den Charakterbogen) in die Bibliothek; die KI liest gezielt die Stellen zur
// Charaktererschaffung und legt einen Katalog an (Schritte, Auswahllisten mit Seitenzahlen, Werte, Formeln, Bogenvorlage).
// Der Katalog liegt auf diesem Gerät (state.kataloge) – nichts davon steckt in der App. Gerechnet wird nicht: Formeln sind Hinweise mit Seitenzahl.
import { state, save } from "./store.js";
import { askJSON, systemPrompt, usesClaude, READ_MODEL } from "./ai.js";
import { search, docText } from "./library.js";
import * as Costs from "./costs.js";

const readModel = () => state.settings.readModel || READ_MODEL;
export const slug = (t) => String(t || "").toLowerCase().replace(/[äÄ]/g, "ae").replace(/[öÖ]/g, "oe").replace(/[üÜ]/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "feld";

// Suchanfragen (deutsch und englisch gemischt, damit beide Buchsprachen treffen) und was daraus gelesen wird
const FRAGEN = [
  { id: "schritte", q: "Charaktererschaffung Schritte Ablauf Charakter erstellen character creation steps", ziel: `{"schritte": [{"titel": string, "hinweis": "1 Satz", "seite": Zahl}]} – die Schritte der Charaktererschaffung in der Reihenfolge des Buches (höchstens 12)` },
  { id: "herkunft", q: "Völker Rassen Spezies Herkunft Abstammung species races ancestry lineage heritage", ziel: `{"bezeichnung": "so nennt das Buch es (z. B. Volk, Spezies, Herkunft)", "eintraege": [{"name": string, "beschreibung": "1–2 Sätze mit den Werteänderungen, falls genannt", "seite": Zahl}]} – alle genannten Optionen` },
  { id: "klasse", q: "Klassen Professionen Berufe Karrieren Archetypen Spielklassen classes professions careers occupations", ziel: `{"bezeichnung": "so nennt das Buch es (z. B. Klasse, Beruf, Profession)", "eintraege": [{"name": string, "beschreibung": "1–2 Sätze", "seite": Zahl}]} – alle genannten Optionen` },
  { id: "hintergrund", q: "Hintergrund Kultur Hintergründe Lebensweg Vorgeschichte background culture upbringing", ziel: `{"bezeichnung": "so nennt das Buch es", "eintraege": [{"name": string, "beschreibung": "1–2 Sätze", "seite": Zahl}]} – alle genannten Optionen` },
  { id: "werte", q: "Attribute Eigenschaften Werte erwürfeln Punkte verteilen ability scores generation attributes roll", ziel: `{"attribute": [{"name": string, "kuerzel": string}], "methoden": [{"name": string, "beschreibung": "wie die Werte entstehen, z. B. Würfelausdruck oder Punktezahl", "wurf": "Würfelausdruck wie 3d6 oder 4d6 oder leer", "seite": Zahl}]}` },
  { id: "fertigkeiten", q: "Fertigkeiten Liste Talente Skills skill list proficiencies", ziel: `{"fertigkeiten": [{"name": string, "attribut": "zugehöriges Attribut, falls genannt", "seite": Zahl}]} – höchstens 60` },
  { id: "abgeleitet", q: "Lebenspunkte Trefferpunkte abgeleitete Werte Formel Rüstungsklasse Initiative hit points derived values sanity luck", ziel: `{"abgeleitet": [{"name": string, "formel": "wie der Wert berechnet wird, wörtlich aus dem Buch", "seite": Zahl}]} – höchstens 15` },
  { id: "ausruestung", q: "Startausrüstung Ausrüstung Geld Anfangsausrüstung starting equipment gold", ziel: `{"ausruestung": "2–3 Sätze, wie die Startausrüstung bestimmt wird (mit Seitenzahl)"}` },
];
const SYS = "Du liest Auszüge aus einem Pen-&-Paper-Regelwerk und ziehst sachlich heraus, was darin steht. Erfinde nichts dazu; was nicht in den Auszügen steht, lass weg. Namen und Begriffe so, wie das Buch sie schreibt.";

/** Aufwand vorab: Anzahl Anfragen und Kosten mit dem günstigen Lesemodell. */
export function analyseSchaetzung(mitBogen) {
  const requests = FRAGEN.length + (mitBogen ? 1 : 0);
  if (!usesClaude()) return { requests, usd: null };
  const u = Costs.costOf(readModel(), { input_tokens: requests * 6500, output_tokens: requests * 1600 });
  return { requests, usd: [u * 0.7, u * 1.6] };
}

async function auszuege(docId, frage) {
  const hits = await search(frage.q, { k: 7, docIds: [docId] });
  return hits.sort((a, b) => a.page - b.page).map((h) => `[Seite ${h.page}]\n${h.text.slice(0, 1800)}`).join("\n\n");
}

/** Liest Regelwerk (und Bogen) und legt den Katalog an. Wirft bei Abbruch oder wenn nichts gefunden wurde. */
export async function analysiere(docId, bogenId, { onProgress, signal } = {}) {
  const doc = state.docs.find((d) => d.id === docId);
  if (!doc) throw new Error("Das Regelwerk gibt es nicht mehr.");
  const kat = { docId, name: doc.name, erstellt: Date.now(), schritte: [], kategorien: [], attribute: [], methoden: [], fertigkeiten: [], abgeleitet: [], ausruestung: "", vorlage: null, bogenName: "" };
  let nr = 0;
  for (const f of FRAGEN) {
    if (signal?.aborted) throw new Error("Abgebrochen.");
    onProgress?.(`Schritt ${++nr} von ${FRAGEN.length + (bogenId ? 1 : 0)}: ${f.id === "schritte" ? "Ablauf der Charaktererschaffung" : f.id === "herkunft" ? "Herkunft und Völker" : f.id === "klasse" ? "Klassen und Berufe" : f.id === "hintergrund" ? "Hintergründe" : f.id === "werte" ? "Werte und Methoden" : f.id === "fertigkeiten" ? "Fertigkeiten" : f.id === "abgeleitet" ? "Abgeleitete Werte" : "Ausrüstung"} …`);
    const text = await auszuege(docId, f);
    if (!text) continue;
    let j = null;
    for (let versuch = 0; versuch < 2 && !j; versuch++) {
      try { j = await askJSON({ signal, system: SYS, model: usesClaude() ? readModel() : undefined, maxTokens: 3500, prompt: `AUSZÜGE AUS „${doc.name}“:\n${text}\n\nGib ein JSON-Objekt dieser Form zurück: ${f.ziel}. Leere Listen sind in Ordnung.` }); }
      catch (e) { if (signal?.aborted) throw e; }
    }
    if (!j || typeof j !== "object") continue;
    if (f.id === "schritte") kat.schritte = (j.schritte || []).filter((x) => x?.titel).slice(0, 12);
    else if (["herkunft", "klasse", "hintergrund"].includes(f.id)) { const l = (j.eintraege || []).filter((x) => x?.name).slice(0, 60); if (l.length) kat.kategorien.push({ id: f.id, bezeichnung: String(j.bezeichnung || { herkunft: "Herkunft", klasse: "Klasse / Beruf", hintergrund: "Hintergrund" }[f.id]).slice(0, 40), eintraege: l }); }
    else if (f.id === "werte") { kat.attribute = (j.attribute || []).filter((x) => x?.name).slice(0, 12).map((x) => ({ k: slug(x.name), name: String(x.name), kurz: String(x.kuerzel || x.name).slice(0, 5) })); kat.methoden = (j.methoden || []).filter((x) => x?.name).slice(0, 6); }
    else if (f.id === "fertigkeiten") kat.fertigkeiten = (j.fertigkeiten || []).filter((x) => x?.name).slice(0, 60);
    else if (f.id === "abgeleitet") kat.abgeleitet = (j.abgeleitet || []).filter((x) => x?.name).slice(0, 15).map((x) => ({ ...x, k: slug(x.name) }));
    else if (f.id === "ausruestung") kat.ausruestung = String(j.ausruestung || "");
  }
  // Charakterbogen: daraus die Felder der Bogenvorlage
  const bogen = bogenId && state.docs.find((d) => d.id === bogenId);
  if (bogen) {
    if (signal?.aborted) throw new Error("Abgebrochen.");
    onProgress?.(`Schritt ${++nr} von ${nr}: Charakterbogen …`);
    const t = (await docText(bogenId)).slice(0, 8).map((c) => c.text).join("\n").slice(0, 7000);
    if (t.length > 80) {
      try {
        const j = await askJSON({ signal, system: SYS, model: usesClaude() ? readModel() : undefined, maxTokens: 3500, prompt: `TEXT DES CHARAKTERBOGENS „${bogen.name}“:\n${t}\n\nLeite eine Bogenvorlage ab. JSON: {"system": "Name des Regelsystems", "sections": [{"title": string, "fields": [{"key": "eindeutiger_schluessel_ohne_leerzeichen", "label": string, "type": "text"|"number"|"textarea"}]}]} – höchstens 8 Abschnitte, alle Felder des Bogens.` });
        if (j?.sections?.length) { kat.vorlage = j; kat.bogenName = bogen.name; }
      } catch (e) { if (signal?.aborted) throw e; }
    }
  }
  const gefunden = kat.kategorien.length + kat.attribute.length + kat.abgeleitet.length + kat.schritte.length;
  if (!gefunden) throw new Error("In diesem Buch wurde nichts zur Charaktererschaffung gefunden. Ist das Regelwerk komplett geladen (bei Scans zuerst lesen lassen)?");
  (state.kataloge ||= {})[docId] = kat; save();
  return kat;
}

/** Ein Katalog als Profil für die Werkstatt (gleiche Form wie die fest eingebauten Systeme, nur ohne Rechnung). */
export function katalogProfil(kat) {
  const attr = kat.attribute.map((a) => [a.k, a.name, a.kurz]);
  const kats = kat.kategorien.map((k) => ({ ...k, key: slug(k.bezeichnung) }));
  const vorlage = () => kat.vorlage || {
    system: `${kat.name} (analysiert)`,
    sections: [
      { title: "Grunddaten", fields: [{ key: "name", label: "Name" }, { key: "spieler", label: "Spieler:in" }, ...kats.map((k) => ({ key: k.key, label: k.bezeichnung })), { key: "konzept", label: "Konzept", type: "textarea" }] },
      ...(attr.length ? [{ title: "Werte", fields: attr.map(([k, n]) => ({ key: k, label: n, type: "number" })) }] : []),
      ...(kat.abgeleitet.length ? [{ title: "Abgeleitete Werte", fields: kat.abgeleitet.map((x) => ({ key: x.k, label: x.name, type: "number" })) }] : []),
      { title: "Fertigkeiten & Ausrüstung", fields: [{ key: "fertigkeiten", label: "Fertigkeiten", type: "textarea" }, { key: "ausruestung", label: "Ausrüstung", type: "textarea" }] },
      { title: "Hintergrund", fields: [{ key: "geschichte", label: "Hintergrundgeschichte", type: "textarea" }, { key: "notizen", label: "Notizen", type: "textarea" }] },
    ],
  };
  return {
    id: "k:" + kat.docId, name: `${kat.name} (analysiert)`, stufe: "analyse", lizenz: "", katalog: kat,
    attribute: attr, methoden: kat.methoden.map((m, i) => ({ id: "m" + i, name: m.name, beschreibung: m.beschreibung, wurf: m.wurf, seite: m.seite })).concat([{ id: "manuell", name: "Von Hand eintragen" }]),
    schritte: ["system", "konzept", ...kats.map((k) => "kat:" + k.key), ...(attr.length ? ["attribute"] : []), ...(kat.abgeleitet.length ? ["abgeleitet"] : []), "ausruestung", "geschichte", "pruefen"],
    kategorien: kats, optionen: null, vorlage,
    berechne: (w) => ({ name: w.name || "", konzept: w.konzept || "", ...Object.fromEntries(kats.map((k) => [k.key, w.wahl?.[k.key] || ""])), ...Object.fromEntries(attr.map(([k]) => [k, Number(w.attr?.[k]) || 0])), ...Object.fromEntries(kat.abgeleitet.map((x) => [x.k, w.abg?.[x.k] ?? ""])), fertigkeiten: "", ausruestung: w.ausruestung || "", geschichte: w.geschichte || "", notizen: "" }),
    pruefe: (w) => { const out = []; if (!w.name) out.push("Es fehlt ein Name."); for (const k of kats) if (!w.wahl?.[k.key]) out.push(`Es fehlt: ${k.bezeichnung}.`); if (attr.length && attr.some(([k]) => !w.attr?.[k])) out.push("Es sind nicht alle Werte festgelegt."); return out; },
    begriffe: {},
  };
}
