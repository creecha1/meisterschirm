// Freie Quellen: Regelwerke, die sich mit einem Klick holen lassen, und Links zu freien Abenteuern.
// Holen geht nur bei Quellen, die das Laden aus dem Browser erlauben (CORS). Alles andere bleibt ein Link:
// Datei speichern, dann in der Bibliothek ablegen. Nichts davon wird mit der App ausgeliefert.
import { importFile } from "./library.js";

const API = "https://api.open5e.com/v1/";

/** Ein Klick: Open5e liefert frei lizenzierte Regeltexte (OGL, CC-BY, ORC) mit erlaubtem Zugriff aus dem Browser. */
export const HOLEN = [
  { id: "wotc-srd", name: "D&D 5e – Grundregeln (SRD 5.1)", system: "dnd5e", art: "regelwerk", lizenz: "SRD 5.1, frei (OGL/CC-BY)", info: "Regeln, Klassen, Völker, Zauber, Monster, magische Gegenstände – englisch." },
  { id: "blackflag", name: "Black Flag Referenzdokument", system: "dnd5e", art: "regelwerk", lizenz: "ORC-Lizenz", info: "Kobold Press, 5e-kompatibel – englisch." },
  { id: "a5e", name: "Level Up Advanced 5e", system: "dnd5e", art: "regelwerk", lizenz: "CC-BY 4.0", info: "Ausgebaute 5e-Regeln – englisch." },
  { id: "tob", name: "Tome of Beasts (Monster)", system: "dnd5e", art: "erweiterung", lizenz: "OGL", info: "Hunderte zusätzliche Monster – englisch." },
  { id: "tob2", name: "Tome of Beasts 2 (Monster)", system: "dnd5e", art: "erweiterung", lizenz: "OGL", info: "Weitere Monster – englisch." },
  { id: "cc", name: "Creature Codex (Monster)", system: "dnd5e", art: "erweiterung", lizenz: "OGL", info: "Weitere Monster – englisch." },
];

/** Nur Link: Diese Seiten erlauben kein Laden aus dem Browser, oder die Lizenz erlaubt keine Weitergabe. */
export const LINKS = [
  { name: "Project Aon – Lone Wolf und weitere Gamebooks", system: "alle", art: "gamebook", url: "https://www.projectaon.org", info: "Kostenlos zum persönlichen Gebrauch. Die Lizenz verbietet die Weitergabe, deshalb nicht mit der App geliefert: Buch dort öffnen, Seite speichern (HTML) und hier laden." },
  { name: "D&D – kostenlose Grundregeln und Einsteiger-Abenteuer (Wizards)", system: "dnd5e", art: "gamebook", url: "https://www.dndbeyond.com/sources/dnd/free-rules", info: "Offizielle Basis-Regeln; dazu Gratis-Abenteuer wie „Peril in Pinebrook“ auf D&D Beyond." },
  { name: "Pathfinder 2e – Archives of Nethys", system: "pf2", art: "regelwerk", url: "https://2e.aonprd.com", info: "Alle freien Regeln online. Zum Nachschlagen im Netz; als Datei nicht angeboten." },
  { name: "Basic Fantasy RPG – frei mit Abenteuermodulen", system: "alle", art: "gamebook", url: "https://www.basicfantasy.org", info: "Komplettes Rollenspiel und viele Module als kostenlose PDFs (Gemeinschaftslizenz)." },
  { name: "itch.io – freie Ein-Abend-Abenteuer für 5e", system: "dnd5e", art: "gamebook", url: "https://itch.io/search?q=free+5e+one-shot", info: "Viele Autoren, die Lizenz steht auf jeder Seite – dort prüfen." },
  { name: "DriveThruRPG – Kostenlos-Bereich", system: "alle", art: "gamebook", url: "https://www.drivethrurpg.com", info: "Filter „Preis: kostenlos“ setzen. Gratis-Regelwerke und Abenteuer vieler Systeme." },
  { name: "Call of Cthulhu – Schnellstart-Regeln (Chaosium)", system: "coc", art: "regelwerk", url: "https://www.chaosium.com", info: "Kostenlose Schnellstart-Regeln samt Einsteigerabenteuer beim Verlag suchen." },
  { name: "DSA – Regel-Wiki (Ulisses)", system: "dsa", art: "regelwerk", url: "https://ulisses-regelwiki.de", info: "Offizielle DSA-5-Regeln online." },
];

const abschnitt = (r) => `## ${r.name}\n${r.desc || ""}`;
const zeilen = (o, felder) => felder.filter(([k]) => o[k] !== undefined && o[k] !== null && o[k] !== "").map(([k, l]) => `${l}: ${Array.isArray(o[k]) ? o[k].join(", ") : o[k]}`).join("\n");
const aktionen = (a) => (Array.isArray(a) ? a.map((x) => `- ${x.name}. ${x.desc}`).join("\n") : "");
const FORMAT = {
  sections: abschnitt,
  conditions: abschnitt,
  feats: (r) => `## ${r.name}\n${r.prerequisite ? "Voraussetzung: " + r.prerequisite + "\n" : ""}${r.desc || ""}`,
  backgrounds: (r) => `## Hintergrund: ${r.name}\n${r.desc || ""}\n${zeilen(r, [["skill_proficiencies", "Fertigkeiten"], ["equipment", "Ausrüstung"], ["feature", "Merkmal"], ["feature_desc", "Beschreibung"]])}`,
  races: (r) => `## Volk: ${r.name}\n${r.desc || ""}\n${r.asi_desc || ""}\n${r.age || ""}\n${r.size || ""}\n${r.speed_desc || ""}\n${r.languages || ""}\n${r.vision || ""}\n${r.traits || ""}`,
  classes: (r) => `## Klasse: ${r.name}\n${r.desc || ""}\n${zeilen(r, [["hit_dice", "Trefferwürfel"], ["prof_armor", "Rüstung"], ["prof_weapons", "Waffen"], ["prof_saving_throws", "Rettungswürfe"], ["prof_skills", "Fertigkeiten"], ["equipment", "Ausrüstung"]])}\n${r.table || ""}`,
  spells: (r) => `## Zauber: ${r.name}\n${r.level || ""} ${r.school || ""} · Zeit: ${r.casting_time || ""} · Reichweite: ${r.range || ""} · Komponenten: ${r.components || ""}${r.material ? " (" + r.material + ")" : ""} · Dauer: ${r.duration || ""}\nKlassen: ${r.dnd_class || ""}\n${r.desc || ""}\n${r.higher_level ? "Auf höheren Graden: " + r.higher_level : ""}`,
  magicitems: (r) => `## Gegenstand: ${r.name}\n${r.type || ""}, ${r.rarity || ""}${r.requires_attunement ? " (Einstimmung: " + r.requires_attunement + ")" : ""}\n${r.desc || ""}`,
  monsters: (r) => `## Monster: ${r.name}\n${r.size || ""} ${r.type || ""}${r.subtype ? " (" + r.subtype + ")" : ""}, ${r.alignment || ""} · Herausforderung ${r.challenge_rating ?? ""}\nRK ${r.armor_class ?? ""}${r.armor_desc ? " (" + r.armor_desc + ")" : ""} · TP ${r.hit_points ?? ""} (${r.hit_dice || ""}) · Bewegung ${typeof r.speed === "object" ? Object.entries(r.speed || {}).map(([k, v]) => k + " " + v).join(", ") : r.speed || ""}\nSTR ${r.strength} GES ${r.dexterity} KON ${r.constitution} INT ${r.intelligence} WEI ${r.wisdom} CHA ${r.charisma}\n${zeilen(r, [["skills_text", ""], ["damage_vulnerabilities", "Verwundbar"], ["damage_resistances", "Resistent"], ["damage_immunities", "Immun"], ["condition_immunities", "Zustandsimmun"], ["senses", "Sinne"], ["languages", "Sprachen"]])}\n${aktionen(r.special_abilities)}\nAktionen:\n${aktionen(r.actions)}${Array.isArray(r.bonus_actions) && r.bonus_actions.length ? "\nBonusaktionen:\n" + aktionen(r.bonus_actions) : ""}${Array.isArray(r.reactions) && r.reactions.length ? "\nReaktionen:\n" + aktionen(r.reactions) : ""}${Array.isArray(r.legendary_actions) && r.legendary_actions.length ? "\nLegendäre Aktionen:\n" + aktionen(r.legendary_actions) : ""}`,
};

async function holeAlle(endpunkt, slug, onProgress, signal) {
  let url = `${API}${endpunkt}/?document__slug=${encodeURIComponent(slug)}&limit=200`;
  const out = [];
  while (url) {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`Open5e antwortet mit Fehler ${r.status}.`);
    const j = await r.json();
    out.push(...(j.results || []));
    onProgress?.(endpunkt, out.length, j.count);
    url = j.next ? j.next.replace(/^http:/, "https:") : null;
  }
  return out;
}

/** Holt ein freies Regelwerk von Open5e und legt es als Buch in der Bibliothek an. */
export async function holeOpen5e(eintrag, onProgress, signal) {
  const teile = [];
  for (const [ep, fmt] of Object.entries(FORMAT)) {
    let liste;
    try { liste = await holeAlle(ep, eintrag.id, (e, n, g) => onProgress?.(`${e}: ${n} von ${g}`), signal); }
    catch (e) { if (e.name === "AbortError" || ep === "sections") throw e; continue; } // einzelne Bereiche dürfen fehlen
    if (liste.length) teile.push(`# ${ep}\n\n` + liste.map(fmt).join("\n\n"));
  }
  const text = teile.join("\n\n");
  if (text.length < 200) throw new Error("Open5e hat zu diesem Buch nichts geliefert.");
  const datei = new File([text], `${eintrag.name}.md`, { type: "text/markdown" });
  return importFile(datei, eintrag.art);
}

const ENDUNG = [[/pdf/, ".pdf"], [/html/, ".html"], [/markdown/, ".md"], [/text\/plain/, ".txt"]];

/** Dateiname aus Adresse und Inhaltstyp, damit die Bibliothek das Format erkennt. */
export function dateiName(url, typ) {
  let n = "Quelle";
  try { n = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || new URL(url).hostname); } catch {}
  n = n.replace(/\.(pdf|html?|txt|md|markdown)$/i, "");
  const e = (ENDUNG.find(([re]) => re.test(typ || "")) || [, /\.pdf($|\?)/i.test(url) ? ".pdf" : ".html"])[1];
  return n + e;
}

/** Lädt eine Internetadresse in die Bibliothek – nur möglich, wenn die Seite das aus dem Browser erlaubt. */
export async function ladeAdresse(url, art, name, onProgress) {
  let u;
  try { u = new URL(url.trim()); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { throw new Error("Das ist keine gültige Internetadresse (https://…)."); }
  let r;
  try { r = await fetch(u.href); }
  catch { const e = new Error("Diese Seite erlaubt das Laden aus der App nicht. Öffne sie, speichere die Datei (PDF oder Seite als HTML) und lege sie dann hier unter „Dateien wählen“ ab."); e.blockiert = true; throw e; }
  if (!r.ok) throw new Error(`Die Seite antwortet mit Fehler ${r.status}.`);
  const blob = await r.blob();
  const datei = new File([blob], name ? name + dateiName(u.href, blob.type || r.headers.get("content-type")).replace(/^.*(\.\w+)$/, "$1") : dateiName(u.href, blob.type || r.headers.get("content-type")), { type: blob.type });
  return importFile(datei, art, onProgress);
}
