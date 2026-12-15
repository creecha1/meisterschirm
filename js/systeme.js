// Regelsysteme für die Charakter-Werkstatt: Schritte, Attribut-Methoden, feste Rechnungen und (bei offenen Systemen) die Auswahllisten.
// Gerechnet wird hier mit festem Code, nie von der KI. Auswahllisten gibt es nur für Systeme mit offener Lizenz (D&D 5e SRD 5.1,
// CC-BY-4.0); bei allen anderen kommt nur das Gerüst mit – die Listen (Klassen, Berufe …) stammen später aus dem eigenen Regelwerk.

export const mod = (w) => Math.floor((Number(w) - 10) / 2);
const vz = (n) => (n >= 0 ? `+${n}` : `${n}`);
export const wuerfel = (n, s) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * s));
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---------------------------------------------------------------- D&D 5e (SRD 5.1)
const A5 = [["str", "Stärke", "STR"], ["dex", "Geschick", "GES"], ["con", "Konstitution", "KON"], ["int", "Intelligenz", "INT"], ["wis", "Weisheit", "WEI"], ["cha", "Charisma", "CHA"]];
const F5 = [
  ["akrobatik", "Akrobatik", "dex"], ["tiere", "Mit Tieren umgehen", "wis"], ["arkane", "Arkane Kunde", "int"], ["athletik", "Athletik", "str"],
  ["taeuschen", "Täuschen", "cha"], ["geschichte", "Geschichte", "int"], ["motiv", "Motiv erkennen", "wis"], ["einschuechtern", "Einschüchtern", "cha"],
  ["nachforschen", "Nachforschungen", "int"], ["medizin", "Medizin", "wis"], ["natur", "Naturkunde", "int"], ["wahrnehmung", "Wahrnehmung", "wis"],
  ["auftreten", "Auftreten", "cha"], ["ueberzeugen", "Überzeugen", "cha"], ["religion", "Religion", "int"], ["fingerfertigkeit", "Fingerfertigkeit", "dex"],
  ["heimlichkeit", "Heimlichkeit", "dex"], ["ueberleben", "Überlebenskunst", "wis"],
];
const ALLE5 = F5.map((f) => f[0]);
const V5 = {
  zwerg: { name: "Zwerg", boni: { con: 2 }, tempo: "7,5 m", groesse: "Mittel", sprachen: "Gemeinsprache, Zwergisch", merkmale: "Dunkelsicht 18 m, Zwergische Zähigkeit, Zwergisches Kampftraining, Steinkundigkeit", unter: { huegel: { name: "Hügelzwerg", boni: { wis: 1 }, lpPlus: 1, merkmale: "Zwergische Zähigkeit: +1 Trefferpunkt je Stufe" } } },
  elf: { name: "Elf", boni: { dex: 2 }, tempo: "9 m", groesse: "Mittel", sprachen: "Gemeinsprache, Elfisch", fertig: ["wahrnehmung"], merkmale: "Dunkelsicht 18 m, Scharfe Sinne, Feenblut, Trance", unter: { hoch: { name: "Hochelf", boni: { int: 1 }, merkmale: "Elfisches Waffentraining, Zaubertrick, eine zusätzliche Sprache" } } },
  halbling: { name: "Halbling", boni: { dex: 2 }, tempo: "7,5 m", groesse: "Klein", sprachen: "Gemeinsprache, Halblingisch", merkmale: "Glück, Tapferkeit, Halblingsgewandtheit", unter: { leichtfuss: { name: "Leichtfuß-Halbling", boni: { cha: 1 }, merkmale: "Natürliche Heimlichkeit" } } },
  mensch: { name: "Mensch", boni: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, tempo: "9 m", groesse: "Mittel", sprachen: "Gemeinsprache und eine weitere Sprache", merkmale: "keine besonderen" },
  drachenblut: { name: "Drachenblütiger", boni: { str: 2, cha: 1 }, tempo: "9 m", groesse: "Mittel", sprachen: "Gemeinsprache, Drakonisch", merkmale: "Drachenerbe, Odemwaffe, Schadensresistenz" },
  gnom: { name: "Gnom", boni: { int: 2 }, tempo: "7,5 m", groesse: "Klein", sprachen: "Gemeinsprache, Gnomisch", merkmale: "Dunkelsicht 18 m, Gnomische Gerissenheit", unter: { fels: { name: "Felsengnom", boni: { con: 1 }, merkmale: "Wissen des Artifex, Tüftler" } } },
  halbelf: { name: "Halbelf", boni: { cha: 2 }, frei: 2, tempo: "9 m", groesse: "Mittel", sprachen: "Gemeinsprache, Elfisch und eine weitere Sprache", freieFertig: 2, merkmale: "Dunkelsicht 18 m, Feenblut, Fertigkeitsvielfalt (zwei Fertigkeiten frei)" },
  halbork: { name: "Halbork", boni: { str: 2, con: 1 }, tempo: "9 m", groesse: "Mittel", sprachen: "Gemeinsprache, Orkisch", fertig: ["einschuechtern"], merkmale: "Dunkelsicht 18 m, Bedrohliches Auftreten, Unbändige Ausdauer, Wilde Angriffe" },
  tiefling: { name: "Tiefling", boni: { cha: 2, int: 1 }, tempo: "9 m", groesse: "Mittel", sprachen: "Gemeinsprache, Infernalisch", merkmale: "Dunkelsicht 18 m, Höllische Resistenz, Infernalisches Erbe" },
};
const K5 = {
  barbar: { name: "Barbar", w: 12, rw: ["str", "con"], n: 2, aus: ["tiere", "athletik", "einschuechtern", "natur", "wahrnehmung", "ueberleben"], rue: "Leichte und mittlere Rüstung, Schilde", waf: "Einfache und Kriegswaffen", m: "Wut, Ungepanzerte Verteidigung" },
  barde: { name: "Barde", w: 8, rw: ["dex", "cha"], n: 3, aus: ALLE5, zau: "cha", rue: "Leichte Rüstung", waf: "Einfache Waffen, Handarmbrüste, Langschwerter, Rapiere, Kurzschwerter", m: "Zauberwirken, Bardische Inspiration (W6)" },
  kleriker: { name: "Kleriker", w: 8, rw: ["wis", "cha"], n: 2, aus: ["geschichte", "motiv", "medizin", "ueberzeugen", "religion"], zau: "wis", rue: "Leichte und mittlere Rüstung, Schilde", waf: "Einfache Waffen", m: "Zauberwirken, Göttliche Domäne" },
  druide: { name: "Druide", w: 8, rw: ["int", "wis"], n: 2, aus: ["arkane", "tiere", "motiv", "medizin", "natur", "wahrnehmung", "religion", "ueberleben"], zau: "wis", rue: "Leichte und mittlere Rüstung, Schilde (kein Metall)", waf: "Keulen, Dolche, Wurfpfeile, Wurfspeere, Streitkolben, Kampfstäbe, Krummsäbel, Sicheln, Schleudern, Speere", m: "Druidisch, Zauberwirken" },
  kaempfer: { name: "Kämpfer", w: 10, rw: ["str", "con"], n: 2, aus: ["akrobatik", "tiere", "athletik", "geschichte", "motiv", "einschuechtern", "wahrnehmung", "ueberleben"], rue: "Alle Rüstungen, Schilde", waf: "Einfache und Kriegswaffen", m: "Kampfstil, Zweiter Atem" },
  moench: { name: "Mönch", w: 8, rw: ["str", "dex"], n: 2, aus: ["akrobatik", "athletik", "geschichte", "motiv", "religion", "heimlichkeit"], rue: "keine", waf: "Einfache Waffen, Kurzschwerter", m: "Ungepanzerte Verteidigung, Kampfkunst" },
  paladin: { name: "Paladin", w: 10, rw: ["wis", "cha"], n: 2, aus: ["athletik", "motiv", "einschuechtern", "medizin", "ueberzeugen", "religion"], rue: "Alle Rüstungen, Schilde", waf: "Einfache und Kriegswaffen", m: "Göttliche Wahrnehmung, Handauflegen" },
  waldlaeufer: { name: "Waldläufer", w: 10, rw: ["str", "dex"], n: 3, aus: ["tiere", "athletik", "motiv", "nachforschen", "natur", "wahrnehmung", "heimlichkeit", "ueberleben"], rue: "Leichte und mittlere Rüstung, Schilde", waf: "Einfache und Kriegswaffen", m: "Bevorzugter Feind, Naturforscher" },
  schurke: { name: "Schurke", w: 8, rw: ["dex", "int"], n: 4, aus: ["akrobatik", "athletik", "taeuschen", "motiv", "einschuechtern", "nachforschen", "wahrnehmung", "auftreten", "ueberzeugen", "fingerfertigkeit", "heimlichkeit"], rue: "Leichte Rüstung", waf: "Einfache Waffen, Handarmbrüste, Langschwerter, Rapiere, Kurzschwerter", m: "Expertise, Hinterhältiger Angriff (1W6), Diebessprache" },
  zauberer: { name: "Zauberer", w: 6, rw: ["con", "cha"], n: 2, aus: ["arkane", "taeuschen", "motiv", "einschuechtern", "ueberzeugen", "religion"], zau: "cha", rue: "keine", waf: "Dolche, Wurfpfeile, Schleudern, Kampfstäbe, Leichte Armbrüste", m: "Zauberwirken, Zauberursprung" },
  hexenmeister: { name: "Hexenmeister", w: 8, rw: ["wis", "cha"], n: 2, aus: ["arkane", "taeuschen", "geschichte", "einschuechtern", "nachforschen", "natur", "religion"], zau: "cha", rue: "Leichte Rüstung", waf: "Einfache Waffen", m: "Überirdischer Schutzherr, Paktmagie" },
  magier: { name: "Magier", w: 6, rw: ["int", "wis"], n: 2, aus: ["arkane", "geschichte", "motiv", "nachforschen", "medizin", "religion"], zau: "int", rue: "keine", waf: "Dolche, Wurfpfeile, Schleudern, Kampfstäbe, Leichte Armbrüste", m: "Zauberwirken, Arkane Erholung" },
};
const H5 = { akolyth: { name: "Akolyth", fertig: ["motiv", "religion"], sprachen: "zwei weitere Sprachen", merkmal: "Zuflucht der Gläubigen" }, eigen: { name: "Eigener Hintergrund", freieFertig: 2, sprachen: "nach Absprache", merkmal: "nach Absprache mit der Spielleitung" } };
export const PUNKTEKAUF = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const STANDARD5 = [15, 14, 13, 12, 10, 8];

function berechne5(w) {
  const v = V5[w.volk], k = K5[w.klasse], h = H5[w.hintergrund], u = v?.unter?.[w.unter];
  const att = {};
  for (const [a] of A5) att[a] = Number(w.attr?.[a] ?? 10) + (v?.boni?.[a] || 0) + (u?.boni?.[a] || 0) + ((w.freiBoni || []).includes(a) ? 1 : 0);
  const m = Object.fromEntries(A5.map(([a]) => [a, mod(att[a])]));
  const ub = 2;
  const fertig = new Set([...(v?.fertig || []), ...(h?.fertig || []), ...(w.fertigkeiten || []), ...(w.freiFertig || [])]);
  const retten = A5.map(([a, n]) => `${n}: ${vz(m[a] + (k?.rw.includes(a) ? ub : 0))}${k?.rw.includes(a) ? " (geübt)" : ""}`).join("\n");
  const skills = F5.map(([key, n, a]) => `${n} (${a.toUpperCase()}): ${vz(m[a] + (fertig.has(key) ? ub : 0))}${fertig.has(key) ? " (geübt)" : ""}`).join("\n");
  const za = k?.zau;
  return {
    name: w.name || "", volk: u ? u.name : v?.name || "", klasse: k?.name || "", stufe: 1, hintergrund: h?.name || "", konzept: w.konzept || "",
    ...Object.fromEntries(A5.map(([a]) => [a, att[a]])), ...Object.fromEntries(A5.map(([a]) => [`${a}_mod`, m[a]])),
    lp: k ? k.w + m.con + (u?.lpPlus || 0) : "", trefferwuerfel: k ? `1W${k.w}` : "", ruestungsklasse: 10 + m.dex, ini: m.dex, bewegung: v?.tempo || "", groesse: v?.groesse || "",
    uebungsbonus: ub, wahrnehmung_passiv: 10 + m.wis + (fertig.has("wahrnehmung") ? ub : 0),
    zauber_attribut: za ? A5.find((x) => x[0] === za)[1] : "", zauber_sg: za ? 8 + ub + m[za] : "", zauber_angriff: za ? vz(ub + m[za]) : "",
    rettungswuerfe: retten, fertigkeiten: skills,
    ausbildung: [k && `Rüstung: ${k.rue}`, k && `Waffen: ${k.waf}`].filter(Boolean).join("\n"),
    merkmale: [v && `Volk: ${v.merkmale}${u ? `; ${u.merkmale}` : ""}`, k && `Klasse: ${k.m}`, h && `Hintergrund: ${h.merkmal}`].filter(Boolean).join("\n"),
    sprachen: v?.sprachen || "", waffen: "", ausruestung: w.ausruestung || "", geld: "", geschichte: w.geschichte || "", ziele: "", notizen: "",
  };
}
function pruefe5(w) {
  const v = V5[w.volk], k = K5[w.klasse], h = H5[w.hintergrund], f = w.fertigkeiten || [], out = [];
  if (!w.name) out.push("Es fehlt ein Name.");
  if (!v) out.push("Es fehlt ein Volk."); if (!k) out.push("Es fehlt eine Klasse."); if (!h) out.push("Es fehlt ein Hintergrund.");
  if (v?.frei && (w.freiBoni || []).length !== v.frei) out.push(`${v.name}: Wähle ${v.frei} Attribute für je +1.`);
  if (k) { const n = f.filter((x) => k.aus.includes(x)).length; if (n !== k.n || f.length !== k.n) out.push(`${k.name}: Wähle genau ${k.n} Klassenfertigkeiten (gewählt: ${f.length}).`); }
  const frei = (v?.freieFertig || 0) + (h?.freieFertig || 0), ff = w.freiFertig || [];
  if (frei && ff.length !== frei) out.push(`Freie Fertigkeiten (Volk/Hintergrund): ${frei} wählen (gewählt: ${ff.length}).`);
  const fest = new Set([...(v?.fertig || []), ...(h?.fertig || [])]);
  const doppelt = [...f, ...ff].filter((x, i, l) => l.indexOf(x) !== i || fest.has(x));
  if (doppelt.length) out.push(`Doppelt geübt: ${[...new Set(doppelt)].map((x) => F5.find((y) => y[0] === x)?.[1] || x).join(", ")} – nimm stattdessen eine andere Fertigkeit.`);
  const werte = A5.map(([a]) => w.attr?.[a]);
  if (werte.some((x) => !x)) out.push("Es sind nicht alle Attribute festgelegt.");
  if (w.methode === "punkte" && sum(werte.map((x) => PUNKTEKAUF[x] ?? 99)) > 27) out.push("Mehr als 27 Punkte beim Punktekauf ausgegeben.");
  if (w.methode === "standard" && [...werte].sort((a, b) => b - a).join() !== STANDARD5.join()) out.push("Die Standardwerte (15, 14, 13, 12, 10, 8) müssen je einmal vergeben werden.");
  return out;
}
const T5 = (system) => ({
  system,
  sections: [
    { title: "Grunddaten", fields: [{ key: "name", label: "Name" }, { key: "spieler", label: "Spieler:in" }, { key: "volk", label: "Volk" }, { key: "klasse", label: "Klasse" }, { key: "stufe", label: "Stufe", type: "number" }, { key: "hintergrund", label: "Hintergrund" }, { key: "konzept", label: "Konzept", type: "textarea" }] },
    { title: "Attribute", fields: A5.map(([a, n]) => ({ key: a, label: n, type: "number" })) },
    { title: "Modifikatoren", fields: A5.map(([a, n]) => ({ key: `${a}_mod`, label: n, type: "number" })) },
    { title: "Werte", fields: [{ key: "lp", label: "Trefferpunkte", type: "number" }, { key: "trefferwuerfel", label: "Trefferwürfel" }, { key: "ruestungsklasse", label: "Rüstungsklasse", type: "number" }, { key: "ini", label: "Initiative", type: "number" }, { key: "bewegung", label: "Bewegungsrate" }, { key: "groesse", label: "Größe" }, { key: "uebungsbonus", label: "Übungsbonus", type: "number" }, { key: "wahrnehmung_passiv", label: "Passive Wahrnehmung", type: "number" }] },
    { title: "Zauberwirken", fields: [{ key: "zauber_attribut", label: "Zauberattribut" }, { key: "zauber_sg", label: "Zauber-SG", type: "number" }, { key: "zauber_angriff", label: "Zauberangriff" }, { key: "zauber", label: "Zauber & Zaubertricks", type: "textarea" }] },
    { title: "Rettungswürfe & Fertigkeiten", fields: [{ key: "rettungswuerfe", label: "Rettungswürfe", type: "textarea" }, { key: "fertigkeiten", label: "Fertigkeiten", type: "textarea" }] },
    { title: "Merkmale & Ausbildung", fields: [{ key: "merkmale", label: "Merkmale", type: "textarea" }, { key: "ausbildung", label: "Rüstung & Waffen", type: "textarea" }, { key: "sprachen", label: "Sprachen", type: "textarea" }] },
    { title: "Ausrüstung", fields: [{ key: "waffen", label: "Waffen", type: "textarea" }, { key: "ausruestung", label: "Ausrüstung", type: "textarea" }, { key: "geld", label: "Geld" }] },
    { title: "Geschichte", fields: [{ key: "geschichte", label: "Hintergrundgeschichte", type: "textarea" }, { key: "ziele", label: "Ziele & Bindungen", type: "textarea" }, { key: "notizen", label: "Notizen", type: "textarea" }] },
  ],
});

// ---------------------------------------------------------------- Call of Cthulhu 7e (nur Gerüst, keine Listen)
const AC = [["str", "Stärke", "STÄ"], ["con", "Konstitution", "KO"], ["siz", "Größe", "GR"], ["dex", "Geschicklichkeit", "GE"], ["app", "Erscheinung", "ER"], ["int", "Intelligenz", "IN"], ["pow", "Willenskraft", "WI"], ["edu", "Bildung", "BI"]];
const KOSTEN_C = { str: [3, 6, 5], con: [3, 6, 5], dex: [3, 6, 5], app: [3, 6, 5], pow: [3, 6, 5], siz: [2, 6, 5, 6], int: [2, 6, 5, 6], edu: [2, 6, 5, 6] };
export const wuerfleCoc = (a) => { const [n, s, f, p = 0] = KOSTEN_C[a]; return (sum(wuerfel(n, s)) + p) * f; };
function berechneC(w) {
  const a = Object.fromEntries(AC.map(([k]) => [k, Number(w.attr?.[k]) || 0]));
  const ss = a.str + a.siz, bk = ss <= 64 ? ["-2", -2] : ss <= 84 ? ["-1", -1] : ss <= 124 ? ["0", 0] : ss <= 164 ? ["+1W4", 1] : ["+1W6", 2];
  const bew = a.dex < a.siz && a.str < a.siz ? 7 : a.dex > a.siz && a.str > a.siz ? 9 : 8;
  const hf = (k) => `${a[k]} / ${Math.floor(a[k] / 2)} / ${Math.floor(a[k] / 5)}`;
  return {
    name: w.name || "", beruf: w.beruf || "", alter: w.alter || "", konzept: w.konzept || "",
    ...a, lp: Math.floor((a.con + a.siz) / 10), stabilitaet: a.pow, magiepunkte: Math.floor(a.pow / 5), glueck: Number(w.glueck) || "", schadensbonus: bk[0], statur: bk[1], bewegung: bew,
    ausweichen: Math.floor(a.dex / 2), muttersprache: a.edu, berufspunkte: a.edu * 4, interessenpunkte: a.int * 2,
    attributwerte: AC.map(([k, n]) => `${n}: ${hf(k)}`).join("\n"), fertigkeiten: "", waffen: "", ausruestung: w.ausruestung || "", geschichte: w.geschichte || "", ziele: "", notizen: "",
  };
}
function pruefeC(w) {
  const out = [];
  if (!w.name) out.push("Es fehlt ein Name.");
  if (AC.some(([k]) => !w.attr?.[k])) out.push("Es sind nicht alle Merkmale festgelegt.");
  if (!w.beruf) out.push("Es fehlt ein Beruf (Regelwerk, Kapitel Berufe).");
  return out;
}
const TC = {
  system: "Call of Cthulhu 7. Edition (Gerüst)",
  sections: [
    { title: "Ermittler:in", fields: [{ key: "name", label: "Name" }, { key: "spieler", label: "Spieler:in" }, { key: "beruf", label: "Beruf" }, { key: "alter", label: "Alter", type: "number" }, { key: "konzept", label: "Konzept", type: "textarea" }] },
    { title: "Merkmale", fields: AC.map(([k, n]) => ({ key: k, label: n, type: "number" })) },
    { title: "Abgeleitete Werte", fields: [{ key: "lp", label: "Trefferpunkte", type: "number" }, { key: "stabilitaet", label: "Stabilität", type: "number" }, { key: "magiepunkte", label: "Magiepunkte", type: "number" }, { key: "glueck", label: "Glück", type: "number" }, { key: "schadensbonus", label: "Schadensbonus" }, { key: "statur", label: "Statur", type: "number" }, { key: "bewegung", label: "Bewegungsrate", type: "number" }, { key: "ausweichen", label: "Ausweichen", type: "number" }, { key: "muttersprache", label: "Muttersprache", type: "number" }] },
    { title: "Punkte & Werte", fields: [{ key: "berufspunkte", label: "Berufspunkte (je nach Beruf, hier BI×4)", type: "number" }, { key: "interessenpunkte", label: "Interessenpunkte (IN×2)", type: "number" }, { key: "attributwerte", label: "Voll / Halb / Fünftel", type: "textarea" }, { key: "fertigkeiten", label: "Fertigkeiten", type: "textarea" }] },
    { title: "Ausrüstung", fields: [{ key: "waffen", label: "Waffen", type: "textarea" }, { key: "ausruestung", label: "Ausrüstung", type: "textarea" }] },
    { title: "Hintergrund", fields: [{ key: "geschichte", label: "Hintergrundgeschichte", type: "textarea" }, { key: "ziele", label: "Überzeugungen & Bindungen", type: "textarea" }, { key: "notizen", label: "Notizen", type: "textarea" }] },
  ],
};

// ---------------------------------------------------------------- Das Schwarze Auge 5 (nur Gerüst, keine Listen)
const AD = [["mu", "Mut", "MU"], ["kl", "Klugheit", "KL"], ["in", "Intuition", "IN"], ["ch", "Charisma", "CH"], ["ff", "Fingerfertigkeit", "FF"], ["ge", "Gewandtheit", "GE"], ["ko", "Konstitution", "KO"], ["kk", "Körperkraft", "KK"]];
const rd = (x) => Math.round(x + 1e-9);
function berechneD(w) {
  const a = Object.fromEntries(AD.map(([k]) => [k, Number(w.attr?.[k]) || 0]));
  return {
    name: w.name || "", spezies: w.spezies || "", kultur: w.kultur || "", profession: w.profession || "", konzept: w.konzept || "", ...a,
    sk_grund: rd((a.mu + a.kl + a.in) / 6), zk_grund: rd((a.ko + a.ko + a.kk) / 6), ausweichen: Math.floor(a.ge / 2), ini: rd((a.mu + a.ge) / 2), lep_grund: a.ko * 2,
    fertigkeiten: "", kampftechniken: "", vorteile: "", nachteile: "", ausruestung: w.ausruestung || "", geschichte: w.geschichte || "", ziele: "", notizen: "",
  };
}
function pruefeD(w) { const out = []; if (!w.name) out.push("Es fehlt ein Name."); if (AD.some(([k]) => !w.attr?.[k])) out.push("Es sind nicht alle Eigenschaften festgelegt."); return out; }
const TD = {
  system: "Das Schwarze Auge 5 (Gerüst)",
  sections: [
    { title: "Held:in", fields: [{ key: "name", label: "Name" }, { key: "spieler", label: "Spieler:in" }, { key: "spezies", label: "Spezies" }, { key: "kultur", label: "Kultur" }, { key: "profession", label: "Profession" }, { key: "konzept", label: "Konzept", type: "textarea" }] },
    { title: "Eigenschaften", fields: AD.map(([k, n]) => ({ key: k, label: n, type: "number" })) },
    { title: "Abgeleitete Werte (Grundformeln, Spezies-Werte aus dem Regelwerk dazurechnen)", fields: [{ key: "lep_grund", label: "LeP: KO×2 + Spezieswert", type: "number" }, { key: "sk_grund", label: "Seelenkraft: (MU+KL+IN)/6 + Spezieswert", type: "number" }, { key: "zk_grund", label: "Zähigkeit: (KO+KO+KK)/6 + Spezieswert", type: "number" }, { key: "ausweichen", label: "Ausweichen: GE/2", type: "number" }, { key: "ini", label: "Initiative: (MU+GE)/2", type: "number" }] },
    { title: "Fertigkeiten & Technik", fields: [{ key: "fertigkeiten", label: "Fertigkeiten", type: "textarea" }, { key: "kampftechniken", label: "Kampftechniken", type: "textarea" }, { key: "vorteile", label: "Vorteile", type: "textarea" }, { key: "nachteile", label: "Nachteile", type: "textarea" }] },
    { title: "Ausrüstung", fields: [{ key: "ausruestung", label: "Ausrüstung", type: "textarea" }] },
    { title: "Hintergrund", fields: [{ key: "geschichte", label: "Hintergrundgeschichte", type: "textarea" }, { key: "ziele", label: "Ziele & Bindungen", type: "textarea" }, { key: "notizen", label: "Notizen", type: "textarea" }] },
  ],
};

export const LIZENZ_5E = "Dieses Werk enthält Material aus dem System Reference Document 5.1 („SRD 5.1“) von Wizards of the Coast LLC (https://dnd.wizards.com/resources/systems-reference-document), lizenziert unter der Creative-Commons-Lizenz Namensnennung 4.0 International (https://creativecommons.org/licenses/by/4.0/legalcode). Namen und Kurzfassungen wurden ins Deutsche übertragen.";

/**
 * Systemprofile. `stufe`: "offen" = Auswahllisten sind eingebaut (freie Lizenz), "geruest" = nur Gerüst; die Listen kommen aus dem eigenen Regelwerk.
 * `schritte`: Reihenfolge der Schritte im Assistenten. `attribute`: [Schlüssel, Name, Kürzel].
 */
export const SYSTEME = {
  dnd5e: {
    id: "dnd5e", name: "D&D 5e (SRD 5.1)", stufe: "offen", lizenz: LIZENZ_5E, erkennen: /D\s?&\s?D|dungeons|5e\b|5\. ?edition/i,
    attribute: A5, methoden: [{ id: "standard", name: "Standardwerte (15, 14, 13, 12, 10, 8)" }, { id: "punkte", name: "Punktekauf (27 Punkte)" }, { id: "wuerfeln", name: "Würfeln (4W6, niedrigsten streichen)" }, { id: "manuell", name: "Von Hand eintragen" }],
    schritte: ["system", "konzept", "volk", "klasse", "hintergrund", "attribute", "fertigkeiten", "ausruestung", "geschichte", "pruefen"],
    optionen: { volk: V5, klasse: K5, hintergrund: H5 }, fertigkeiten: F5, berechne: berechne5, pruefe: pruefe5, vorlage: () => T5("D&D 5e (SRD 5.1)"),
    begriffe: { volk: "Volk", klasse: "Klasse", hintergrund: "Hintergrund" },
  },
  coc7: {
    id: "coc7", name: "Call of Cthulhu 7. Edition (Gerüst)", stufe: "geruest", lizenz: "", erkennen: /cthulhu|call of|cthulhu 7|chaosium|pegasus/i,
    attribute: AC, methoden: [{ id: "wuerfeln", name: "Würfeln (3W6×5 bzw. (2W6+6)×5)" }, { id: "manuell", name: "Von Hand eintragen" }],
    schritte: ["system", "konzept", "beruf", "attribute", "ausruestung", "geschichte", "pruefen"], optionen: null, berechne: berechneC, pruefe: pruefeC, vorlage: () => TC,
    begriffe: { beruf: "Beruf" },
  },
  dsa5: {
    id: "dsa5", name: "Das Schwarze Auge 5 (Gerüst)", stufe: "geruest", lizenz: "", erkennen: /schwarze auge|\bDSA\b|aventur/i,
    attribute: AD, methoden: [{ id: "manuell", name: "Von Hand eintragen (Startwerte je nach Erfahrungsgrad, meist 8 bis 14)" }],
    schritte: ["system", "konzept", "herkunft", "attribute", "ausruestung", "geschichte", "pruefen"], optionen: null, berechne: berechneD, pruefe: pruefeD, vorlage: () => TD,
    begriffe: {},
  },
};
/** Welches System passt zu den geladenen Büchern? (Name der Bücher gegen die Erkennung) */
export function systemFuer(namen) { const t = namen.join(" "); return Object.values(SYSTEME).find((s) => s.erkennen.test(t))?.id || ""; }
export { A5, F5, V5, K5, H5, AC, AD, vz, sum };
