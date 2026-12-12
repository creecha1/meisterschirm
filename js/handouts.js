// Handout-Generator: Briefe, Steckbriefe, Zeitungen, Telegramme, Tagebücher, Terminals – im Canvas gezeichnet.
import { rng } from "./maps.js";

const HAND = "'Segoe Script', 'Bradley Hand', 'Snell Roundhand', 'Brush Script MT', 'Apple Chancery', cursive";
const SERIF = "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif";
const OLD = "'IM Fell English', 'Goudy Old Style', Garamond, Georgia, serif";
const MONO = "'Courier New', Courier, ui-monospace, monospace";
const TERM = "ui-monospace, 'SFMono-Regular', Consolas, 'Courier New', monospace";

/**
 * Arten von Handouts. `hint` steuert die KI: welche Felder wie gefüllt werden.
 * Felder: kopf, titel, untertitel, datum, text, unterschrift, fusszeile
 */
export const KINDS = {
  brief: {
    name: "✉️ Brief / Schriftrolle", w: 900,
    hint: "Ein handgeschriebener Brief. kopf: leer oder Ort; datum: Datum im Weltstil; titel: Anrede (z. B. „Werter Herr Baron,“); text: Brieftext; unterschrift: Name des Absenders; fusszeile: optional ein Nachsatz (P.S.).",
  },
  steckbrief: {
    name: "🎯 Steckbrief", w: 820,
    hint: "Ein Steckbrief/Fahndungsplakat. kopf: „GESUCHT“ oder passend (z. B. „TOT ODER LEBENDIG“); titel: Name der gesuchten Person; untertitel: Vergehen in wenigen Worten; text: Beschreibung (Aussehen, Kennzeichen, zuletzt gesehen), 3–5 kurze Zeilen; fusszeile: Belohnung; unterschrift: ausstellende Obrigkeit.",
  },
  zeitung: {
    name: "📰 Zeitung / Flugblatt", w: 1000,
    hint: "Ein Zeitungsartikel. kopf: Name der Zeitung; datum: Ausgabe und Datum; titel: Schlagzeile; untertitel: Unterzeile; text: Artikel in 3–5 Absätzen; unterschrift: Kürzel des Reporters; fusszeile: eine kurze Randnotiz oder Anzeige.",
  },
  telegramm: {
    name: "📠 Telegramm (1920er)", w: 900,
    hint: "Ein Telegramm der 1920er. kopf: Absendeort und Amt; datum: Datum und Uhrzeit; titel: Empfänger; text: knapper Telegrammstil in GROSSBUCHSTABEN, Sätze enden mit STOP; unterschrift: Absender; fusszeile: Telegrammnummer und Wortzahl.",
  },
  tagebuch: {
    name: "📓 Tagebuchseite", w: 860,
    hint: "Eine Tagebuchseite. datum: Datum des Eintrags; titel: leer oder kurze Überschrift; text: persönlicher, gehetzter oder verstörter Eintrag in der Ich-Form; unterschrift: Initialen oder leer; fusszeile: leer oder hastig gekritzelter Satz am Rand.",
  },
  terminal: {
    name: "🖥️ Terminal / Datapad", w: 1000,
    hint: "Ein Computer-/Datapad-Ausdruck in der Zukunft. kopf: Systemname und Zugriffsstufe; datum: Zeitstempel; titel: Betreff/Dateiname; untertitel: Absender → Empfänger; text: Nachricht oder Logbuch, sachlich, ggf. mit [ZENSIERT]-Stellen; unterschrift: Kennung; fusszeile: Statuszeile (z. B. Verschlüsselung, Prüfsumme).",
  },
};

export const EMPTY = { kopf: "", titel: "", untertitel: "", datum: "", text: "", unterschrift: "", fusszeile: "" };

// ---------- Hilfen ----------
function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text || "").split("\n")) {
    if (!para.trim()) { lines.push(""); continue; }
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; }
      else line = test;
    }
    lines.push(line);
  }
  while (lines.length && !lines.at(-1)) lines.pop();
  return lines;
}

/** Zeichnet einen Textblock ab y, gibt das neue y zurück. */
function block(ctx, text, { x, y, w, font, lh, color, align = "left", draw }) {
  if (!text) return y;
  ctx.font = font;
  const lines = wrap(ctx, text, w);
  for (const l of lines) {
    if (draw) {
      ctx.fillStyle = color; ctx.textAlign = align;
      ctx.fillText(l, align === "center" ? x + w / 2 : align === "right" ? x + w : x, y);
    }
    y += l ? lh : lh * 0.6;
  }
  return y;
}

function paper(ctx, w, h, r, { base, edge, stains = 6, stainColor = "rgba(120,80,30,.08)", fibers = true }) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  // Flecken
  for (let i = 0; i < stains; i++) {
    const x = r() * w, y = r() * h, rad = 30 + r() * 140;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, stainColor); g.addColorStop(0.7, stainColor); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
  // Fasern
  if (fibers) {
    ctx.strokeStyle = "rgba(90,60,20,.05)"; ctx.lineWidth = 1;
    for (let i = 0; i < w * h / 2500; i++) { const x = r() * w, y = r() * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - .5) * 30, y + (r() - .5) * 6); ctx.stroke(); }
  }
  // dunkle Ränder
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, edge);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function seal(ctx, x, y, r, rand) {
  ctx.save();
  ctx.fillStyle = "#8e1f1a";
  ctx.beginPath();
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 14) {
    const rr = r * (0.88 + rand() * 0.18);
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fill();
  ctx.fillStyle = "#6e1410"; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,200,180,.35)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// ---------- Layouts: (ctx, d, w, r, draw) → Höhe ----------
const LAYOUTS = {
  brief(ctx, d, w, r, draw) {
    const m = 90, tw = w - 2 * m, ink = "#2b1a0e";
    let y = 110;
    if (d.kopf || d.datum) {
      y = block(ctx, [d.kopf, d.datum].filter(Boolean).join(", "), { x: m, y, w: tw, font: `italic 24px ${SERIF}`, lh: 34, color: ink, align: "right", draw }) + 20;
    }
    y = block(ctx, d.titel, { x: m, y, w: tw, font: `30px ${HAND}`, lh: 44, color: ink, draw }) + 14;
    y = block(ctx, d.text, { x: m, y, w: tw, font: `27px ${HAND}`, lh: 44, color: ink, draw }) + 30;
    y = block(ctx, d.unterschrift, { x: m, y, w: tw, font: `34px ${HAND}`, lh: 48, color: ink, align: "right", draw });
    if (d.fusszeile) y = block(ctx, d.fusszeile, { x: m, y: y + 30, w: tw, font: `italic 23px ${HAND}`, lh: 36, color: ink, draw });
    if (draw) seal(ctx, m + 50, y + 40, 46, r);
    return y + 130;
  },
  steckbrief(ctx, d, w, r, draw) {
    const m = 70, tw = w - 2 * m, ink = "#24170c";
    let y = 120;
    y = block(ctx, (d.kopf || "GESUCHT").toUpperCase(), { x: m, y, w: tw, font: `bold 96px ${OLD}`, lh: 104, color: ink, align: "center", draw }) + 10;
    // Bildrahmen
    const bw = 360, bh = 300, bx = (w - bw) / 2;
    if (draw) {
      ctx.fillStyle = "rgba(60,40,20,.10)"; ctx.fillRect(bx, y, bw, bh);
      ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.strokeRect(bx, y, bw, bh);
      // Schattenriss (auf den Rahmen begrenzt)
      ctx.save(); ctx.beginPath(); ctx.rect(bx + 2, y + 2, bw - 4, bh - 4); ctx.clip();
      ctx.fillStyle = "rgba(36,23,12,.55)";
      ctx.beginPath(); ctx.ellipse(w / 2, y + 120, 62, 76, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w / 2, y + bh + 40, 150, 140, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.font = `bold 120px ${OLD}`; ctx.fillStyle = "rgba(245,230,200,.75)"; ctx.textAlign = "center"; ctx.fillText("?", w / 2, y + 160);
      ctx.restore();
    }
    y += bh + 70;
    y = block(ctx, d.titel, { x: m, y, w: tw, font: `bold 50px ${OLD}`, lh: 58, color: ink, align: "center", draw });
    y = block(ctx, d.untertitel, { x: m, y: y + 4, w: tw, font: `italic 30px ${OLD}`, lh: 40, color: ink, align: "center", draw }) + 20;
    y = block(ctx, d.text, { x: m + 20, y, w: tw - 40, font: `26px ${OLD}`, lh: 38, color: ink, align: "center", draw }) + 26;
    if (d.fusszeile) {
      if (draw) { ctx.fillStyle = ink; ctx.fillRect(m + 60, y - 22, tw - 120, 3); }
      y = block(ctx, d.fusszeile.toUpperCase(), { x: m, y: y + 34, w: tw, font: `bold 42px ${OLD}`, lh: 52, color: "#6e1a12", align: "center", draw });
      if (draw) { ctx.fillStyle = ink; ctx.fillRect(m + 60, y - 10, tw - 120, 3); }
      y += 20;
    }
    y = block(ctx, d.unterschrift, { x: m, y: y + 20, w: tw, font: `italic 24px ${OLD}`, lh: 34, color: ink, align: "center", draw });
    if (draw) { ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.strokeRect(28, 28, w - 56, y + 50 - 28); }
    return y + 80;
  },
  zeitung(ctx, d, w, r, draw) {
    const m = 60, tw = w - 2 * m, ink = "#1c1c1a";
    let y = 100;
    y = block(ctx, d.kopf || "Der Bote", { x: m, y, w: tw, font: `bold 78px ${OLD}`, lh: 84, color: ink, align: "center", draw });
    if (draw) { ctx.fillStyle = ink; ctx.fillRect(m, y - 40, tw, 4); ctx.fillRect(m, y + 6, tw, 1.5); }
    y = block(ctx, d.datum, { x: m, y: y - 8, w: tw, font: `italic 20px ${SERIF}`, lh: 28, color: ink, align: "center", draw }) + 48;
    y = block(ctx, d.titel, { x: m, y, w: tw, font: `bold 54px ${SERIF}`, lh: 62, color: ink, align: "center", draw });
    y = block(ctx, d.untertitel, { x: m, y: y + 4, w: tw, font: `italic 28px ${SERIF}`, lh: 36, color: ink, align: "center", draw }) + 18;
    // Zwei Spalten
    const gap = 40, cw = (tw - gap) / 2, lh = 30;
    ctx.font = `21px ${SERIF}`;
    const lines = wrap(ctx, d.text, cw);
    const half = Math.ceil(lines.length / 2);
    if (draw) {
      ctx.fillStyle = ink; ctx.textAlign = "left";
      lines.forEach((l, i) => { const col = i < half ? 0 : 1; const row = col ? i - half : i; ctx.fillText(l, m + col * (cw + gap), y + row * lh); });
      ctx.fillRect(m + cw + gap / 2, y - 22, 1, half * lh);
    }
    y += half * lh + 6;
    y = block(ctx, d.unterschrift, { x: m, y, w: tw, font: `italic 20px ${SERIF}`, lh: 28, color: ink, align: "right", draw });
    if (d.fusszeile) {
      if (draw) { ctx.fillStyle = ink; ctx.fillRect(m, y + 4, tw, 1.5); }
      y = block(ctx, d.fusszeile, { x: m + 20, y: y + 44, w: tw - 40, font: `19px ${SERIF}`, lh: 27, color: ink, align: "center", draw });
    }
    return y + 60;
  },
  telegramm(ctx, d, w, r, draw) {
    const m = 70, tw = w - 2 * m, ink = "#22201b", acc = "#7a2e1c";
    let y = 90;
    y = block(ctx, "TELEGRAMM", { x: m, y, w: tw, font: `bold 56px ${SERIF}`, lh: 62, color: acc, align: "center", draw });
    if (draw) { ctx.fillStyle = acc; ctx.fillRect(m, y - 32, tw, 3); }
    y = block(ctx, [d.kopf, d.datum].filter(Boolean).join("   ·   "), { x: m, y: y + 6, w: tw, font: `18px ${SERIF}`, lh: 26, color: acc, align: "center", draw }) + 26;
    if (d.titel) y = block(ctx, "AN: " + d.titel.toUpperCase(), { x: m, y, w: tw, font: `bold 24px ${MONO}`, lh: 34, color: ink, draw }) + 16;
    // aufgeklebte Streifen
    ctx.font = `bold 26px ${MONO}`;
    const lines = wrap(ctx, String(d.text || "").toUpperCase(), tw - 40);
    for (const l of lines) {
      if (draw && l) { ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(m, y - 28, Math.min(tw, ctx.measureText(l).width + 40), 38); ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.fillText(l, m + 20, y); }
      y += l ? 46 : 20;
    }
    y = block(ctx, d.unterschrift ? "— " + d.unterschrift.toUpperCase() : "", { x: m, y: y + 10, w: tw, font: `bold 26px ${MONO}`, lh: 36, color: ink, align: "right", draw });
    if (d.fusszeile) { if (draw) { ctx.fillStyle = acc; ctx.fillRect(m, y + 6, tw, 2); } y = block(ctx, d.fusszeile, { x: m, y: y + 40, w: tw, font: `16px ${SERIF}`, lh: 24, color: acc, draw }); }
    return y + 60;
  },
  tagebuch(ctx, d, w, r, draw) {
    const m = 120, tw = w - m - (d.fusszeile ? 120 : 60), ink = "#1f2a48", lh = 44;
    let y = 100;
    const top = 70;
    y = block(ctx, d.datum, { x: m, y, w: tw, font: `30px ${HAND}`, lh, color: ink, draw });
    y = block(ctx, d.titel, { x: m, y, w: tw, font: `bold 30px ${HAND}`, lh, color: ink, draw });
    ctx.font = `26px ${HAND}`;
    const lines = wrap(ctx, d.text, tw);
    if (draw) {
      ctx.textAlign = "left";
      lines.forEach((l, i) => {
        ctx.save();
        ctx.translate(m + (r() - .5) * 3, y + i * lh);
        ctx.rotate((r() - .5) * 0.012 + (i / lines.length) * 0.01);
        ctx.fillStyle = ink; ctx.fillText(l, 0, 0);
        ctx.restore();
      });
    }
    y += lines.length * lh + 10;
    y = block(ctx, d.unterschrift, { x: m, y, w: tw, font: `30px ${HAND}`, lh, color: ink, align: "right", draw });
    let end = y + 40;
    if (d.fusszeile && draw) {
      ctx.save(); ctx.translate(w - 70, top + 40); ctx.rotate(Math.PI / 2 - 0.03);
      ctx.font = `bold 24px ${HAND}`; ctx.fillStyle = "#7a1b16"; ctx.textAlign = "left"; ctx.fillText(d.fusszeile, 0, 0); ctx.restore();
    }
    if (d.fusszeile) { ctx.font = `bold 24px ${HAND}`; end = Math.max(end, top + 80 + ctx.measureText(d.fusszeile).width); }
    return end;
  },
  terminal(ctx, d, w, r, draw) {
    const m = 60, tw = w - 2 * m, ink = "#7cf3c8", dim = "#3aa88a", lh = 34;
    let y = 0;
    if (draw) {
      ctx.fillStyle = "#0b2a26"; ctx.fillRect(0, 0, w, 56);
      ctx.fillStyle = ink; ctx.font = `bold 20px ${TERM}`; ctx.textAlign = "left"; ctx.fillText(("▣ " + (d.kopf || "SYSTEM")).toUpperCase(), m, 36);
      ctx.textAlign = "right"; ctx.fillText(d.datum || "", w - m, 36);
    }
    y = 110;
    y = block(ctx, d.titel ? "> " + d.titel : "", { x: m, y, w: tw, font: `bold 30px ${TERM}`, lh: 40, color: ink, draw });
    y = block(ctx, d.untertitel, { x: m, y: y + 2, w: tw, font: `20px ${TERM}`, lh: 28, color: dim, draw });
    if (draw) { ctx.fillStyle = dim; ctx.fillRect(m, y + 2, tw, 1); }
    y += 40;
    ctx.font = `22px ${TERM}`;
    const lines = wrap(ctx, d.text, tw);
    if (draw) {
      ctx.textAlign = "left";
      lines.forEach((l, i) => {
        const yy = y + i * lh;
        // [ZENSIERT] als Balken
        let x = m;
        for (const part of l.split(/(\[[^\]]*ZENSIERT[^\]]*\]|█+)/i)) {
          if (!part) continue;
          const pw = ctx.measureText(part).width;
          if (/ZENSIERT|█/i.test(part)) { ctx.fillStyle = ink; ctx.fillRect(x, yy - 20, pw, 26); }
          else { ctx.fillStyle = ink; ctx.fillText(part, x, yy); }
          x += pw;
        }
      });
    }
    y += lines.length * lh + 16;
    y = block(ctx, d.unterschrift ? "-- " + d.unterschrift : "", { x: m, y, w: tw, font: `22px ${TERM}`, lh, color: ink, draw });
    if (d.fusszeile) { if (draw) { ctx.fillStyle = dim; ctx.fillRect(m, y + 2, tw, 1); } y = block(ctx, d.fusszeile, { x: m, y: y + 34, w: tw, font: `18px ${TERM}`, lh: 26, color: dim, draw }); }
    if (draw) { ctx.fillStyle = ink; ctx.fillRect(m, y + 6, 14, 24); }
    return y + 70;
  },
};

const BACKGROUNDS = {
  brief: (ctx, w, h, r) => paper(ctx, w, h, r, { base: "#ead7ac", edge: "rgba(90,50,10,.55)", stains: 8 }),
  steckbrief: (ctx, w, h, r) => paper(ctx, w, h, r, { base: "#e3cfa2", edge: "rgba(80,45,10,.6)", stains: 10, stainColor: "rgba(110,70,20,.10)" }),
  zeitung: (ctx, w, h, r) => paper(ctx, w, h, r, { base: "#ece6d6", edge: "rgba(90,80,50,.35)", stains: 4, stainColor: "rgba(140,120,60,.08)", fibers: false }),
  telegramm: (ctx, w, h, r) => paper(ctx, w, h, r, { base: "#e9dfb8", edge: "rgba(110,90,40,.35)", stains: 3, fibers: false }),
  tagebuch: (ctx, w, h, r) => {
    paper(ctx, w, h, r, { base: "#f1ead6", edge: "rgba(80,70,50,.35)", stains: 5, stainColor: "rgba(100,80,40,.07)" });
    ctx.strokeStyle = "rgba(70,110,170,.28)"; ctx.lineWidth = 1.2;
    for (let y = 100 + 10; y < h - 20; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(190,50,50,.45)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(100, 0); ctx.lineTo(100, h); ctx.stroke();
    // Tintenklecks im linken Rand
    ctx.fillStyle = "rgba(31,42,72,.55)";
    const x = 30 + r() * 40, y = h * (0.45 + r() * 0.4);
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(x + (r() - .5) * 40, y + (r() - .5) * 30, 4 + r() * 12, 0, Math.PI * 2); ctx.fill(); }
  },
  terminal: (ctx, w, h) => {
    ctx.fillStyle = "#03110f"; ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    g.addColorStop(0, "rgba(60,255,190,.07)"); g.addColorStop(1, "rgba(0,0,0,.5)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  },
};

/** Zeichnet ein Handout ins Canvas (Größe wird angepasst). */
export function drawHandout(canvas, kind, data, seed = "1") {
  const k = KINDS[kind] ? kind : "brief";
  const d = { ...EMPTY, ...data };
  const w = KINDS[k].w;
  const ctx = canvas.getContext("2d");
  canvas.width = w; canvas.height = 400;
  ctx.textBaseline = "alphabetic";
  const h = Math.max(Math.ceil(LAYOUTS[k](ctx, d, w, rng(seed + "m"), false)), Math.round(w * 0.6));
  canvas.width = w; canvas.height = h;
  BACKGROUNDS[k](ctx, w, h, rng(seed));
  LAYOUTS[k](ctx, d, w, rng(seed + "d"), true);
  if (k === "terminal") {
    ctx.fillStyle = "rgba(0,0,0,.18)";
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);
  }
  return canvas;
}

/** Text-Fassung (für Gedächtnis, Log, Kopieren). */
export function handoutText(kind, d) {
  return [d.kopf, d.datum, d.titel && `**${d.titel}**`, d.untertitel && `*${d.untertitel}*`, d.text, d.unterschrift && `— ${d.unterschrift}`, d.fusszeile]
    .filter(Boolean).join("\n\n");
}
