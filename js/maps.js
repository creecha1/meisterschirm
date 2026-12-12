// Prozeduraler Kartengenerator: Welt/Region, Stadt, Dungeon, Battlemap – in mehreren Stilen.
export const W = 1400, H = 1000;

// ---------- Zufall & Rauschen ----------
export function rng(seed) {
  let a = hashSeed(seed);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(s) {
  s = String(s);
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return h >>> 0;
}
function makeNoise(r) {
  const perm = new Uint8Array(512);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h, x, y) => { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v); };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const n2 = (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    return lerp(lerp(grad(perm[a], x, y), grad(perm[b], x - 1, y), u), lerp(grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1), u), v) * 0.35 + 0.5;
  };
  return (x, y, oct = 5) => {
    let s = 0, amp = 1, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += amp * n2(x * f, y * f); norm += amp; amp *= 0.5; f *= 2; }
    return s / norm;
  };
}

// ---------- Stile ----------
export const STYLES = {
  pergament: { name: "Pergament (Tinte)", bg: "#efe2c4", ink: "#3b2a1a", water: "#d9cfae", land: "#efe2c4", font: "'IM Fell English', Georgia, serif", label: "#2a1d10" },
  atlas: { name: "Farbiger Atlas", bg: "#9cc4e4", ink: "#2b3a42", water: "#8fbfe0", land: "#c9d99a", font: "Georgia, serif", label: "#1d2a30" },
  aquarell: { name: "Aquarell", bg: "#f6f1e6", ink: "#4a4038", water: "#b9d4dc", land: "#e8e0c8", font: "'Palatino Linotype', Georgia, serif", label: "#3a2f28" },
  nacht: { name: "Hologramm / Sci-Fi", bg: "#04111c", ink: "#4de1ff", water: "#062033", land: "#0b2a3a", font: "'Courier New', monospace", label: "#a8f3ff" },
  druck: { name: "Schwarz-Weiß (druckfreundlich)", bg: "#ffffff", ink: "#111111", water: "#ffffff", land: "#ffffff", font: "Georgia, serif", label: "#000000" },
};

export const TYPES = {
  welt: "Welt / Kontinent",
  insel: "Inselreich",
  region: "Region (Küste, Täler)",
  stadt: "Stadt",
  dungeon: "Dungeon / Höhle",
  battle: "Battlemap (Raster)",
};

// ---------- Namensgenerator (Fallback ohne KI) ----------
const SYL = {
  a: ["Kes", "Tann", "Wal", "Brun", "Eld", "Mor", "Ash", "Fal", "Grim", "Hel", "Ul", "Ra", "Sil", "Dorn", "Fels", "Ost", "Wolf", "Rab", "Eis", "Lind"],
  b: ["sel", "en", "ar", "or", "ing", "ur", "ow", "eth", "ald", "ix", "an", "ra", "ma", "ri", "ul"],
  c: ["bruck", "heim", "furt", "stein", "burg", "tal", "wald", "hafen", "au", "rode", "feld", "mark", "wacht", "grund"],
};
export function fakeName(r, kind = "ort") {
  const p = (l) => l[Math.floor(r() * l.length)];
  const base = p(SYL.a) + (r() < 0.4 ? p(SYL.b) : "");
  if (kind === "ort") return base + p(SYL.c);
  if (kind === "berg") return p(["Die ", "", ""]) + base + p(["gipfel", "zinnen", "horn", "berge", "kamm"]);
  if (kind === "wasser") return p(["See von ", "", "Bucht von ", ""]) + base + p(["see", "", "", "wasser"]);
  if (kind === "wald") return base + p(["wald", "forst", "hain", "dickicht"]);
  if (kind === "region") return p(["Mark ", "Land ", "", "Grafschaft "]) + base + p(["ien", "land", "en", "mark"]);
  return base;
}

// ---------- Hauptfunktion ----------
export function generate(canvas, opts) {
  const o = Object.assign({ type: "welt", style: "pergament", seed: "1", sea: 0.5, mountains: 0.5, forest: 0.5, moisture: 0.5, coast: "keine", river: true, names: {}, title: "" }, opts);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const r = rng(o.seed + o.type);
  const st = STYLES[o.style] || STYLES.pergament;
  let labels;
  if (o.type === "stadt") labels = drawCity(ctx, r, o, st);
  else if (o.type === "dungeon") labels = drawDungeon(ctx, r, o, st);
  else if (o.type === "battle") labels = drawBattle(ctx, r, o, st);
  else labels = drawTerrain(ctx, r, o, st);
  finish(ctx, r, o, st);
  return labels;
}

// ---------- Terrain (Welt, Insel, Region) ----------
function drawTerrain(ctx, r, o, st) {
  const cell = 5, gw = Math.ceil(W / cell) + 1, gh = Math.ceil(H / cell) + 1;
  const noise = makeNoise(r), moist = makeNoise(r);
  const scale = o.type === "region" ? 1.6 : o.type === "insel" ? 4.2 : 2.6;
  const h = new Float32Array(gw * gh), m = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const nx = x / gw, ny = y / gh;
    let v = noise(nx * scale + 10, ny * scale * (H / W) + 10, 6);
    v += (noise(nx * scale * 3 + 50, ny * scale * 3 + 50, 3) - 0.5) * 0.25 * o.mountains;
    const dx = nx - 0.5, dy = ny - 0.5;
    if (o.type === "welt") v -= Math.pow(Math.hypot(dx * 1.1, dy * 1.3), 2.2) * 0.9;
    if (o.type === "insel") v -= Math.pow(Math.hypot(dx, dy * 1.2), 2) * 0.9;
    if (o.type === "region") v += 0.08;
    const c = o.coast;
    if (c === "west") v -= Math.max(0, 0.35 - nx) * 1.6;
    if (c === "ost") v -= Math.max(0, nx - 0.65) * 1.6;
    if (c === "nord") v -= Math.max(0, 0.35 - ny) * 1.6;
    if (c === "süd") v -= Math.max(0, ny - 0.65) * 1.6;
    h[y * gw + x] = v;
    m[y * gw + x] = moist(nx * 3 + 99, ny * 3 + 99, 4) + (o.moisture - 0.5) * 0.4;
  }
  const at = (x, y) => h[Math.max(0, Math.min(gh - 1, y)) * gw + Math.max(0, Math.min(gw - 1, x))];
  // Schwellen über Quantile: Landanteil und Gebirgsanteil steuern direkt, unabhängig vom Rauschen
  const sorted = Float32Array.from(h).sort();
  const q = (p) => sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(p * sorted.length)))];
  const landShare = { welt: 0.42, insel: 0.3, region: 0.7 }[o.type] * (1.35 - o.sea * 0.7);
  const sea = q(1 - Math.min(0.92, landShare));
  const landQ = (p) => q(1 - Math.min(0.92, landShare) * (1 - p));
  const mtn = landQ(0.9 - o.mountains * 0.14), hill = landQ(0.68 - o.mountains * 0.1);
  const biome = (v, mo) => {
    if (v < sea - 0.08) return "tief";
    if (v < sea) return "flach";
    if (v < sea + 0.015) return "strand";
    if (v > mtn + (1 - mtn) * 0.45) return "schnee";
    if (v > mtn) return "berg";
    if (v > hill) return mo > 0.62 ? "wald" : "huegel";
    if (mo < 0.36) return "wueste";
    if (mo > 0.68 && v < sea + 0.05) return "sumpf";
    if (mo > 0.52 - o.forest * 0.15) return "wald";
    return "gras";
  };

  // Hintergrund / Flächen
  const pal = palette(o.style);
  ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const v = h[y * gw + x], b = biome(v, m[y * gw + x]);
    let col = pal[b];
    if (o.style === "atlas" && !["tief", "flach"].includes(b)) col = shade(col, (v - sea) * 0.9);
    if (o.style === "aquarell") col = shade(col, (r() - 0.5) * 0.06);
    ctx.fillStyle = col;
    ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
  }
  if (o.style === "aquarell") softBlur(ctx);

  // Küstenlinien und Höhenlinien
  ctx.lineCap = "round";
  const contour = (t, color, width, dash) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath();
    marching(h, gw, gh, t, cell, (x1, y1, x2, y2) => { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); });
    ctx.stroke(); ctx.setLineDash([]);
  };
  if (o.style === "nacht") {
    for (let t = sea; t < 1; t += 0.035) contour(t, `rgba(77,225,255,${t === sea ? 0.95 : 0.35})`, t === sea ? 2 : 1);
    contour(sea - 0.04, "rgba(77,225,255,0.18)", 1, [4, 6]);
  } else {
    // Wellenlinien vor der Küste (klassischer Kartenstil)
    if (o.style !== "atlas") for (let i = 1; i <= 3; i++) contour(sea - i * 0.022, withAlpha(st.ink, 0.35 - i * 0.08), 1);
    else contour(sea - 0.08, "rgba(40,80,120,0.25)", 1);
    if (o.style === "atlas") for (let t = hill; t < 1; t += 0.05) contour(t, "rgba(80,60,30,0.25)", 0.8);
    contour(sea, st.ink, o.style === "druck" ? 2.2 : 1.8);
  }

  // Symbole: Berge, Hügel, Wald, Sumpf, Wüste
  const symbols = [];
  for (let y = 4; y < gh - 4; y += 3) for (let x = 4; x < gw - 4; x += 3) {
    const jx = x + Math.floor(r() * 3) - 1, jy = y + Math.floor(r() * 3) - 1;
    const v = at(jx, jy), b = biome(v, m[jy * gw + jx]);
    symbols.push({ b, x: jx * cell, y: jy * cell, v });
  }
  symbols.sort((a, b) => a.y - b.y);
  const symbolStyle = o.style !== "atlas" || true;
  for (const s of symbols) {
    if (!symbolStyle) break;
    if ((s.b === "berg" || s.b === "schnee") && r() < 0.75) drawMountain(ctx, s.x, s.y, 12 + (s.v - mtn) * 120 + r() * 6, st, o.style, s.b === "schnee");
    else if (s.b === "huegel" && r() < 0.35) drawHill(ctx, s.x, s.y, st, o.style);
    else if (s.b === "wald" && r() < 0.8) drawTree(ctx, s.x, s.y, 4 + r() * 2.5, st, o.style);
    else if (s.b === "sumpf" && r() < 0.4) drawMarsh(ctx, s.x, s.y, st);
    else if (s.b === "wueste" && r() < 0.12) drawDune(ctx, s.x, s.y, st);
  }

  // Flüsse
  const rivers = [];
  if (o.river) {
    const tries = o.type === "region" ? 5 : 9;
    for (let i = 0; i < tries * 6 && rivers.length < tries; i++) {
      let x = Math.floor(r() * gw), y = Math.floor(r() * gh);
      if (at(x, y) < mtn - 0.02) continue;
      const path = [[x, y]];
      const seen = new Set();
      for (let step = 0; step < 600; step++) {
        seen.add(y * gw + x);
        let best = null, bv = at(x, y) + 0.004;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const nv = at(x + dx, y + dy) + r() * 0.003;
          if (!seen.has((y + dy) * gw + x + dx) && nv < bv) { bv = nv; best = [x + dx, y + dy]; }
        }
        if (!best) break;
        [x, y] = best; path.push(best);
        if (at(x, y) < sea) break;
      }
      if (path.length > 25 && at(x, y) < sea) rivers.push(path);
    }
    ctx.strokeStyle = o.style === "nacht" ? "#4de1ff" : o.style === "atlas" ? "#3f7fb8" : o.style === "aquarell" ? "#6d9fb4" : st.ink;
    for (const p of rivers) {
      ctx.beginPath();
      p.forEach(([x, y], i) => {
        const px = x * cell + cell / 2, py = y * cell + cell / 2;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.lineWidth = o.style === "nacht" ? 1.2 : 1.6;
      ctx.stroke();
    }
  }

  // Städte
  const cities = [];
  const want = o.type === "region" ? 9 : 12;
  for (let i = 0; i < 4000 && cities.length < want; i++) {
    const x = Math.floor(r() * gw * 0.9 + gw * 0.05), y = Math.floor(r() * gh * 0.9 + gh * 0.05);
    const v = at(x, y);
    if (v < sea + 0.01 || v > mtn) continue;
    const coastal = at(x + 3, y) < sea || at(x - 3, y) < sea || at(x, y + 3) < sea || at(x, y - 3) < sea;
    const nearRiver = rivers.some((p) => p.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < 4));
    if (!coastal && !nearRiver && r() < 0.8) continue;
    const px = x * cell, py = y * cell;
    if (cities.some((c) => Math.hypot(c.x - px, c.y - py) < 150)) continue;
    cities.push({ x: px, y: py });
  }
  // Straßen (minimaler Spannbaum)
  if (cities.length > 1) {
    const inTree = [0], edges = [];
    while (inTree.length < cities.length) {
      let best = null;
      for (const a of inTree) cities.forEach((c, j) => {
        if (inTree.includes(j)) return;
        const d = Math.hypot(cities[a].x - c.x, cities[a].y - c.y);
        if (!best || d < best.d) best = { a, b: j, d };
      });
      inTree.push(best.b); edges.push(best);
    }
    ctx.strokeStyle = o.style === "nacht" ? "rgba(255,200,80,0.7)" : withAlpha(st.ink, 0.6);
    ctx.lineWidth = 1.2; ctx.setLineDash(o.style === "nacht" ? [2, 4] : [5, 4]);
    for (const e of edges) {
      const A = cities[e.a], B = cities[e.b];
      if (e.d > 420) continue;
      const mx = (A.x + B.x) / 2 + (r() - 0.5) * 40, my = (A.y + B.y) / 2 + (r() - 0.5) * 40;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx, my, B.x, B.y); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Beschriftungen sammeln
  const N = o.names || {};
  const pick = (arr, i, kind) => (arr && arr[i]) || fakeName(r, kind);
  const labels = [];
  cities.forEach((c, i) => {
    const capital = i === 0;
    drawCity(ctx, null, null, st, { x: c.x, y: c.y, capital, style: o.style });
    labels.push({ x: c.x + 10, y: c.y - 8, text: pick(N.cities, i, "ort"), size: capital ? 20 : 15, kind: "ort", bold: capital });
  });
  // Gebiete für Gebirge, Wälder, Gewässer
  const groupLabel = (pred, arr, kind, size) => {
    const pts = symbols.filter((s) => pred(s.b));
    const used = [];
    let k = 0;
    for (let i = 0; i < 40 && k < (arr?.length || 3); i++) {
      const s = pts[Math.floor(r() * pts.length)];
      if (!s || used.some((u) => Math.hypot(u.x - s.x, u.y - s.y) < 260) || labels.some((l) => Math.hypot(l.x - s.x, l.y - s.y) < 90)) continue;
      used.push(s);
      labels.push({ x: s.x, y: s.y + 18, text: pick(arr, k, kind), size, kind, italic: true, center: true });
      k++;
    }
  };
  groupLabel((b) => b === "berg" || b === "schnee", N.mountains, "berg", 15);
  groupLabel((b) => b === "wald", N.forests, "wald", 14);
  // Meere: Punkte mit Wasser
  const waterPts = symbols.filter((s) => s.b === "tief");
  let wk = 0;
  for (let i = 0; i < 60 && wk < (N.waters?.length || 2); i++) {
    const s = waterPts[Math.floor(r() * waterPts.length)];
    if (!s || s.x < 120 || s.x > W - 200 || s.y < 120 || s.y > H - 80) continue;
    if (labels.some((l) => Math.hypot(l.x - s.x, l.y - s.y) < 260)) continue;
    labels.push({ x: s.x, y: s.y, text: pick(N.waters, wk, "wasser"), size: 18, kind: "wasser", italic: true, center: true, spaced: true });
    wk++;
  }
  // Regionen in großer Schrift
  const landPts = symbols.filter((s) => !["tief", "flach"].includes(s.b));
  let rk = 0;
  for (let i = 0; i < 60 && rk < (N.regions?.length || 2); i++) {
    const s = landPts[Math.floor(r() * landPts.length)];
    if (!s || labels.some((l) => Math.hypot(l.x - s.x, l.y - s.y) < 200)) continue;
    labels.push({ x: s.x, y: s.y, text: pick(N.regions, rk, "region").toUpperCase(), size: 24, kind: "region", center: true, spaced: true, faint: true });
    rk++;
  }
  drawLabels(ctx, labels, st, o.style);
  return labels;
}

function palette(style) {
  const P = {
    pergament: { tief: "#d6c9a4", flach: "#ddd1ae", strand: "#e9dcb8", gras: "#ece0c0", wald: "#e6dab7", huegel: "#e7d9b5", berg: "#e3d4ad", schnee: "#f2e9d3", sumpf: "#ddd6b3", wueste: "#f0e2bc" },
    atlas: { tief: "#6fa6d6", flach: "#9cc8e8", strand: "#efe3b0", gras: "#a9cc7a", wald: "#6fa45a", huegel: "#c4c07e", berg: "#a8916c", schnee: "#f4f4f4", sumpf: "#8fa77a", wueste: "#e8d391" },
    aquarell: { tief: "#a9c8d4", flach: "#c4dbe1", strand: "#efe6cc", gras: "#d6e0b4", wald: "#b5cc9c", huegel: "#e0d6ac", berg: "#cfc1a4", schnee: "#f7f5ef", sumpf: "#c3cfaa", wueste: "#f0dfb0" },
    nacht: { tief: "#03101a", flach: "#05182a", strand: "#0a2638", gras: "#0b2a3a", wald: "#0a2d36", huegel: "#0e3242", berg: "#123a4c", schnee: "#1a4a5e", sumpf: "#0b2a33", wueste: "#13303a" },
    druck: { tief: "#ffffff", flach: "#ffffff", strand: "#ffffff", gras: "#ffffff", wald: "#ffffff", huegel: "#ffffff", berg: "#ffffff", schnee: "#ffffff", sumpf: "#ffffff", wueste: "#ffffff" },
  };
  return P[style] || P.pergament;
}

// Marching Squares: ruft seg(x1,y1,x2,y2) für jede Konturlinie auf
function marching(h, gw, gh, t, cell, seg) {
  const v = (x, y) => h[y * gw + x];
  const lerp = (a, b) => (t - a) / (b - a || 1e-6);
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
    const a = v(x, y), b = v(x + 1, y), c = v(x + 1, y + 1), d = v(x, y + 1);
    const idx = (a >= t ? 8 : 0) | (b >= t ? 4 : 0) | (c >= t ? 2 : 0) | (d >= t ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const X = x * cell, Y = y * cell;
    const top = [X + lerp(a, b) * cell, Y], right = [X + cell, Y + lerp(b, c) * cell];
    const bottom = [X + lerp(d, c) * cell, Y + cell], left = [X, Y + lerp(a, d) * cell];
    const L = (p, q) => seg(p[0], p[1], q[0], q[1]);
    switch (idx) {
      case 1: case 14: L(left, bottom); break;
      case 2: case 13: L(bottom, right); break;
      case 3: case 12: L(left, right); break;
      case 4: case 11: L(top, right); break;
      case 5: L(left, top); L(bottom, right); break;
      case 6: case 9: L(top, bottom); break;
      case 7: case 8: L(left, top); break;
      case 10: L(top, right); L(left, bottom); break;
    }
  }
}

function drawMountain(ctx, x, y, s, st, style, snow) {
  s = Math.min(s, 26);
  ctx.lineWidth = 1.3;
  if (style === "nacht") {
    ctx.strokeStyle = "rgba(77,225,255,0.8)";
    ctx.beginPath(); ctx.moveTo(x - s * 0.7, y); ctx.lineTo(x, y - s); ctx.lineTo(x + s * 0.7, y); ctx.stroke();
    return;
  }
  ctx.fillStyle = style === "atlas" ? "#b39b74" : style === "aquarell" ? "rgba(180,160,130,0.6)" : st.bg;
  ctx.strokeStyle = st.ink;
  ctx.beginPath(); ctx.moveTo(x - s * 0.75, y); ctx.lineTo(x - s * 0.1, y - s); ctx.lineTo(x + s * 0.15, y - s * 0.8); ctx.lineTo(x + s * 0.75, y); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Schattenschraffur
  ctx.beginPath();
  for (let i = 1; i < 5; i++) { const t = i / 5; ctx.moveTo(x - s * 0.1 + t * s * 0.25, y - s + t * s * 0.2 + t * s * 0.6); ctx.lineTo(x + s * 0.05 + t * s * 0.5, y); }
  ctx.lineWidth = 0.7; ctx.stroke();
  if (snow) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.6); ctx.lineTo(x - s * 0.1, y - s); ctx.lineTo(x + s * 0.12, y - s * 0.78); ctx.lineTo(x + 0.02 * s, y - s * 0.62); ctx.closePath(); ctx.fill(); }
}
function drawHill(ctx, x, y, st, style) {
  ctx.strokeStyle = style === "nacht" ? "rgba(77,225,255,0.5)" : withAlpha(st.ink, 0.8); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y + 5, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
}
function drawTree(ctx, x, y, s, st, style) {
  if (style === "nacht") { ctx.fillStyle = "rgba(77,225,255,0.35)"; ctx.fillRect(x, y, 2, 2); return; }
  ctx.fillStyle = style === "atlas" ? "#4f8a44" : style === "aquarell" ? "rgba(110,150,100,0.7)" : st.bg;
  ctx.strokeStyle = style === "atlas" ? "#2f5a2a" : st.ink; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(x, y - s, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + s * 0.6); ctx.stroke();
}
function drawMarsh(ctx, x, y, st) {
  ctx.strokeStyle = withAlpha(st.ink, 0.7); ctx.lineWidth = 0.9; ctx.beginPath();
  ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y - 3);
  ctx.moveTo(x, y); ctx.lineTo(x, y - 6); ctx.stroke();
}
function drawDune(ctx, x, y, st) {
  ctx.strokeStyle = withAlpha(st.ink, 0.5); ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x, y - 6, x + 8, y); ctx.stroke();
}

// ---------- Stadt ----------
function drawCity(ctx, r, o, st, marker) {
  if (marker) {
    const { x, y, capital, style } = marker;
    ctx.fillStyle = style === "nacht" ? "#ffcc55" : capital ? "#a02020" : st.ink;
    ctx.strokeStyle = style === "nacht" ? "#ffcc55" : st.ink;
    if (capital) {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
    return;
  }
  const pal = cityPalette(o.style, st);
  ctx.fillStyle = pal.ground; ctx.fillRect(0, 0, W, H);
  texture(ctx, r, o.style);
  const cx = W / 2 + (r() - 0.5) * 80, cy = H / 2 + (r() - 0.5) * 60;
  const R = 340 + r() * 60;
  const noise = makeNoise(r);
  // Mauerverlauf
  const wall = [];
  const nW = 14 + Math.floor(r() * 6);
  for (let i = 0; i < nW; i++) {
    const a = (i / nW) * Math.PI * 2;
    const rr = R * (0.82 + noise(Math.cos(a) + 3, Math.sin(a) + 3, 2) * 0.35);
    wall.push([cx + Math.cos(a) * rr * 1.15, cy + Math.sin(a) * rr * 0.85]);
  }
  // Fluss
  const river = [];
  if (o.river) {
    const y0 = r() * H, y1 = r() * H;
    for (let i = 0; i <= 30; i++) { const t = i / 30; river.push([t * W, y0 + (y1 - y0) * t + Math.sin(t * 6 + r()) * 40]); }
    ctx.strokeStyle = pal.water; ctx.lineWidth = 46; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); river.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.strokeStyle = pal.line; ctx.lineWidth = 1.2;
    for (const off of [-23, 23]) { ctx.beginPath(); river.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + off) : ctx.moveTo(x, y + off))); ctx.stroke(); }
  }
  // Tore und Hauptstraßen
  const gates = [0, Math.floor(nW / 4), Math.floor(nW / 2), Math.floor((3 * nW) / 4)].map((i) => wall[i]);
  const market = [cx + (r() - 0.5) * 60, cy + (r() - 0.5) * 60];
  const roads = gates.map((g) => {
    const out = [g[0] + (g[0] - cx) * 0.8, g[1] + (g[1] - cy) * 0.8];
    const mid = [(g[0] + market[0]) / 2 + (r() - 0.5) * 60, (g[1] + market[1]) / 2 + (r() - 0.5) * 60];
    return [out, g, mid, market];
  });
  // Nebenstraßen: Ring
  const ring = wall.map(([x, y]) => [cx + (x - cx) * 0.55 + (r() - 0.5) * 20, cy + (y - cy) * 0.55 + (r() - 0.5) * 20]);
  const allRoads = [...roads, [...ring, ring[0]]];
  ctx.strokeStyle = pal.road; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const rd of allRoads) { ctx.lineWidth = rd.length > 6 ? 10 : 16; ctx.beginPath(); rd.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
  // Gebäude
  const inside = (x, y) => pointInPoly(x, y, wall);
  const distRoad = (x, y) => Math.min(...allRoads.map((rd) => distPolyline(x, y, rd)), river.length ? distPolyline(x, y, river) - 18 : 1e9);
  const houses = [];
  for (let i = 0; i < 9000 && houses.length < 900; i++) {
    const x = r() * W, y = r() * H;
    const isIn = inside(x, y);
    const d = distRoad(x, y);
    if (d < 12) continue;
    if (Math.hypot(x - market[0], y - market[1]) < 55) continue;
    if (!isIn && (d > 40 || r() < 0.7)) continue;
    if (isIn && d > 90 && r() < 0.6) continue;
    const w = 10 + r() * 14, hgt = 8 + r() * 10;
    if (houses.some((h) => Math.abs(h.x - x) < (h.w + w) / 2 + 2 && Math.abs(h.y - y) < (h.h + hgt) / 2 + 2)) continue;
    houses.push({ x, y, w, h: hgt, a: (r() - 0.5) * 0.5 });
  }
  for (const h of houses) {
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
    ctx.fillStyle = pal.house; ctx.strokeStyle = pal.line; ctx.lineWidth = 1;
    ctx.fillRect(-h.w / 2, -h.h / 2, h.w, h.h); ctx.strokeRect(-h.w / 2, -h.h / 2, h.w, h.h);
    if (o.style !== "nacht") { ctx.beginPath(); ctx.moveTo(-h.w / 2, 0); ctx.lineTo(h.w / 2, 0); ctx.lineWidth = 0.5; ctx.stroke(); }
    ctx.restore();
  }
  // Mauer
  ctx.strokeStyle = pal.wall; ctx.lineWidth = 7; ctx.beginPath();
  wall.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
  for (const [x, y] of wall) { ctx.fillStyle = pal.wall; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); }
  // Marktplatz
  ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(market[0], market[1], 40, 0, Math.PI * 2); ctx.stroke();
  // Felder/Bäume außerhalb
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H;
    if (inside(x, y) || distRoad(x, y) < 20) continue;
    drawTree(ctx, x, y, 4 + r() * 3, { ...st, bg: pal.tree, ink: pal.line }, o.style === "atlas" ? "atlas" : o.style);
  }
  const N = o.names || {};
  const districts = N.regions?.length ? N.regions : ["Marktviertel", "Hafenviertel", "Tempelbezirk", "Handwerkergasse"];
  const labels = [{ x: market[0], y: market[1] + 5, text: (N.places && N.places[0]) || "Marktplatz", size: 16, center: true, italic: true }];
  districts.slice(0, 4).forEach((d, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    labels.push({ x: cx + Math.cos(a) * R * 0.45, y: cy + Math.sin(a) * R * 0.38, text: d, size: 15, center: true, italic: true, bg: true });
  });
  (N.places || []).slice(1, 6).forEach((p, i) => {
    const h = houses[Math.floor(r() * houses.length)];
    if (h) labels.push({ x: h.x, y: h.y - 12, text: `${i + 1}. ${p}`, size: 13, bg: true });
  });
  drawLabels(ctx, labels, st, o.style);
  return labels;
}
function cityPalette(style, st) {
  return {
    pergament: { ground: "#efe2c4", road: "#e2d1a8", house: "#c9a878", line: "#3b2a1a", wall: "#5b4630", water: "#cdbf9a", tree: "#e6d8b4" },
    atlas: { ground: "#cfe0a8", road: "#efe6cf", house: "#c96f4f", line: "#43302a", wall: "#7d7468", water: "#86b9de", tree: "#4f8a44" },
    aquarell: { ground: "#f3ecda", road: "#ece2c8", house: "#d8a38c", line: "#5a4a40", wall: "#8f8170", water: "#b5d2dc", tree: "#b5cc9c" },
    nacht: { ground: "#04111c", road: "#0c2b3d", house: "#0e3550", line: "#4de1ff", wall: "#4de1ff", water: "#062a44", tree: "#0a2d36" },
    druck: { ground: "#ffffff", road: "#ffffff", house: "#dddddd", line: "#111111", wall: "#111111", water: "#eeeeee", tree: "#ffffff" },
  }[style] || cityPalette("pergament", st);
}

// ---------- Dungeon ----------
function drawDungeon(ctx, r, o, st) {
  const T = 25, gw = Math.floor(W / T), gh = Math.floor(H / T);
  const grid = Array.from({ length: gh }, () => Array(gw).fill(0));
  const rooms = [];
  const count = 9 + Math.floor(r() * 5);
  for (let i = 0; i < 400 && rooms.length < count; i++) {
    const w = 4 + Math.floor(r() * 7), h = 3 + Math.floor(r() * 6);
    const x = 1 + Math.floor(r() * (gw - w - 2)), y = 1 + Math.floor(r() * (gh - h - 2));
    if (rooms.some((q) => x < q.x + q.w + 2 && x + w + 2 > q.x && y < q.y + q.h + 2 && y + h + 2 > q.y)) continue;
    const round = r() < 0.15;
    rooms.push({ x, y, w, h, round });
  }
  rooms.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const q of rooms) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) {
    if (q.round) { const dx = (x + 0.5 - (q.x + q.w / 2)) / (q.w / 2), dy = (y + 0.5 - (q.y + q.h / 2)) / (q.h / 2); if (dx * dx + dy * dy > 1.05) continue; }
    grid[y][x] = 1;
  }
  const center = (q) => [Math.floor(q.x + q.w / 2), Math.floor(q.y + q.h / 2)];
  const carve = (a, b) => {
    let [x, y] = a; const [tx, ty] = b;
    const horizFirst = r() < 0.5;
    const stepX = () => { while (x !== tx) { x += Math.sign(tx - x); if (!grid[y][x]) grid[y][x] = 2; } };
    const stepY = () => { while (y !== ty) { y += Math.sign(ty - y); if (!grid[y][x]) grid[y][x] = 2; } };
    horizFirst ? (stepX(), stepY()) : (stepY(), stepX());
  };
  // Verbindungen: Spannbaum + ein paar Extras
  const conn = [0];
  while (conn.length < rooms.length) {
    let best = null;
    for (const a of conn) rooms.forEach((q, j) => { if (conn.includes(j)) return; const d = Math.hypot(...center(rooms[a]).map((v, k) => v - center(q)[k])); if (!best || d < best.d) best = { a, j, d }; });
    carve(center(rooms[best.a]), center(rooms[best.j])); conn.push(best.j);
  }
  for (let i = 0; i < 2; i++) { const a = rooms[Math.floor(r() * rooms.length)], b = rooms[Math.floor(r() * rooms.length)]; if (a !== b) carve(center(a), center(b)); }

  const blue = o.style === "atlas";
  const pal = {
    bg: o.style === "nacht" ? "#04111c" : blue ? "#3a6ea5" : o.style === "druck" ? "#ffffff" : o.style === "aquarell" ? "#5b5148" : "#3b2a1a",
    floor: o.style === "nacht" ? "#082236" : blue ? "#ffffff" : o.style === "aquarell" ? "#f3ecda" : "#efe2c4",
    grid: o.style === "nacht" ? "rgba(77,225,255,0.25)" : blue ? "rgba(58,110,165,0.35)" : "rgba(59,42,26,0.22)",
    wall: o.style === "nacht" ? "#4de1ff" : blue ? "#3a6ea5" : "#3b2a1a",
  };
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  if (o.style === "druck") {
    // Schraffur um Räume
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 0.7;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (!grid[y][x] && neighbours(grid, x, y)) {
      ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = r() * Math.PI; ctx.moveTo(x * T + 12 + Math.cos(a) * 10, y * T + 12 + Math.sin(a) * 10); ctx.lineTo(x * T + 12 - Math.cos(a) * 10, y * T + 12 - Math.sin(a) * 10); } ctx.stroke();
    }
  }
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid[y][x]) { ctx.fillStyle = pal.floor; ctx.fillRect(x * T, y * T, T, T); }
  ctx.strokeStyle = pal.grid; ctx.lineWidth = 1;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid[y][x]) ctx.strokeRect(x * T + 0.5, y * T + 0.5, T, T);
  // Wände
  ctx.strokeStyle = pal.wall; ctx.lineWidth = 3; ctx.beginPath();
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid[y][x]) {
    if (!grid[y - 1]?.[x]) { ctx.moveTo(x * T, y * T); ctx.lineTo(x * T + T, y * T); }
    if (!grid[y + 1]?.[x]) { ctx.moveTo(x * T, y * T + T); ctx.lineTo(x * T + T, y * T + T); }
    if (!grid[y][x - 1]) { ctx.moveTo(x * T, y * T); ctx.lineTo(x * T, y * T + T); }
    if (!grid[y][x + 1]) { ctx.moveTo(x * T + T, y * T); ctx.lineTo(x * T + T, y * T + T); }
  }
  ctx.stroke();
  // Türen: Gang trifft Raum
  ctx.fillStyle = pal.floor; ctx.strokeStyle = pal.wall; ctx.lineWidth = 1.5;
  for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) if (grid[y][x] === 2) {
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => grid[y + dy][x + dx] === 1);
    if (nb && r() < 0.6) {
      const horiz = nb[1] !== 0;
      const w = horiz ? T * 0.7 : T * 0.3, h = horiz ? T * 0.3 : T * 0.7;
      ctx.fillRect(x * T + (T - w) / 2, y * T + (T - h) / 2, w, h); ctx.strokeRect(x * T + (T - w) / 2, y * T + (T - h) / 2, w, h);
    }
  }
  // Einrichtung
  for (const q of rooms) {
    if (r() < 0.35) { // Säulen
      ctx.fillStyle = pal.wall;
      for (const [px, py] of [[q.x + 1, q.y + 1], [q.x + q.w - 2, q.y + 1], [q.x + 1, q.y + q.h - 2], [q.x + q.w - 2, q.y + q.h - 2]]) if (grid[py]?.[px] === 1) { ctx.beginPath(); ctx.arc(px * T + T / 2, py * T + T / 2, 6, 0, Math.PI * 2); ctx.fill(); }
    }
    if (r() < 0.25) { // Treppe
      const px = q.x + q.w - 1, py = q.y;
      ctx.strokeStyle = pal.wall; ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(px * T + 3, py * T + 3 + i * 4.5); ctx.lineTo(px * T + T - 3, py * T + 3 + i * 4.5); ctx.stroke(); }
    }
  }
  const N = o.names || {};
  const labels = rooms.map((q, i) => ({ x: (q.x + q.w / 2) * T, y: (q.y + q.h / 2) * T + 6, text: String(i + 1), size: 20, center: true, bold: true, room: (N.places || [])[i] || "" }));
  drawLabels(ctx, labels, { ...st, label: o.style === "nacht" ? "#a8f3ff" : blue ? "#3a6ea5" : "#3b2a1a" }, o.style, true);
  return labels;
}
function neighbours(g, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy]?.[x + dx]) return true;
  return false;
}

// ---------- Battlemap ----------
function drawBattle(ctx, r, o, st) {
  const T = 50, gw = W / T, gh = H / T;
  const noise = makeNoise(r);
  const k = (o.keywords || "").toLowerCase();
  const pal = {
    pergament: { g1: "#d9cfa0", g2: "#c8be8c", road: "#c9b38a", water: "#8fb3c0", rock: "#8c8576", tree: "#5d7a45", wall: "#5b4630", line: "rgba(0,0,0,0.25)" },
    atlas: { g1: "#8fb36a", g2: "#7ca35a", road: "#c8ad7f", water: "#5a9bd0", rock: "#8a8a8a", tree: "#3f6f35", wall: "#6b5a48", line: "rgba(0,0,0,0.22)" },
    aquarell: { g1: "#cfdcb2", g2: "#bfd09f", road: "#e4d3b0", water: "#a9cbd8", rock: "#a8a39a", tree: "#86a877", wall: "#8f8170", line: "rgba(60,50,40,0.2)" },
    nacht: { g1: "#061a26", g2: "#082233", road: "#0f3044", water: "#03263f", rock: "#1c4a5e", tree: "#0d3a3a", wall: "#4de1ff", line: "rgba(77,225,255,0.3)" },
    druck: { g1: "#ffffff", g2: "#f2f2f2", road: "#e6e6e6", water: "#d0d0d0", rock: "#9a9a9a", tree: "#777777", wall: "#111111", line: "rgba(0,0,0,0.35)" },
  }[o.style];
  const c1 = hexRgb(pal.g1), c2 = hexRgb(pal.g2);
  for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 5) {
    const t = Math.max(0, Math.min(1, (noise(x / 260, y / 260, 4) - 0.35) * 3.2 + (r() - 0.5) * 0.08));
    ctx.fillStyle = `rgb(${c1.map((v, i) => Math.round(v + (c2[i] - v) * t)).join(",")})`;
    ctx.fillRect(x, y, 5, 5);
  }
  const labels = [];
  // Weg
  if (/weg|straße|strasse|pfad|hohlweg|road/.test(k) || r() < 0.5) {
    const y0 = H * (0.3 + r() * 0.4);
    ctx.strokeStyle = pal.road; ctx.lineWidth = 110; ctx.lineCap = "round"; ctx.beginPath();
    for (let x = -50; x <= W + 50; x += 50) { const y = y0 + Math.sin(x / 260 + r() * 0.2) * 80; x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
    if (/hohlweg|schlucht/.test(k)) { // Böschungen
      ctx.strokeStyle = pal.wall; ctx.lineWidth = 3; ctx.setLineDash([10, 6]);
      for (const off of [-80, 80]) { ctx.beginPath(); for (let x = -50; x <= W + 50; x += 50) { const y = y0 + Math.sin(x / 260) * 80 + off; x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
      ctx.setLineDash([]);
    }
  }
  // Fluss / Bach
  if (/fluss|bach|wasser|teich|see|river/.test(k)) {
    const x0 = W * (0.2 + r() * 0.6);
    ctx.strokeStyle = pal.water; ctx.lineWidth = /fluss|river/.test(k) ? 120 : 50; ctx.beginPath();
    for (let y = -50; y <= H + 50; y += 50) { const x = x0 + Math.sin(y / 200) * 90; y < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // Gebäude / Ruine
  if (/haus|hütte|ruine|turm|gebäude|taverne|house|ruin/.test(k)) {
    const bx = Math.floor(2 + r() * (gw - 10)) * T, by = Math.floor(2 + r() * (gh - 8)) * T, bw = (4 + Math.floor(r() * 3)) * T, bh = (3 + Math.floor(r() * 3)) * T;
    ctx.fillStyle = o.style === "nacht" ? "#0a2a3a" : "#b89b74"; ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = pal.wall; ctx.lineWidth = 8;
    const ruin = /ruine|ruin/.test(k);
    ctx.setLineDash(ruin ? [T * 1.2, T * 0.6] : []); ctx.strokeRect(bx, by, bw, bh); ctx.setLineDash([]);
    if (!ruin) { ctx.fillStyle = pal.g1; ctx.fillRect(bx + bw / 2 - 20, by + bh - 6, 40, 12); }
    labels.push({ x: bx + bw / 2, y: by - 10, text: /turm/.test(k) ? "Turm" : ruin ? "Ruine" : "Gebäude", size: 16, center: true, bg: true });
  }
  // Felsen und Bäume
  const trees = /wald|forst|bäume|forest/.test(k) ? 70 : 25, rocks = /fels|stein|geröll|rock/.test(k) ? 30 : 10;
  for (let i = 0; i < rocks; i++) {
    const x = r() * W, y = r() * H, s = 12 + r() * 22;
    ctx.fillStyle = pal.rock; ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let a = 0; a < 7; a++) { const ang = (a / 7) * Math.PI * 2, rr = s * (0.7 + r() * 0.4); a ? ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr) : ctx.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  for (let i = 0; i < trees; i++) {
    const x = r() * W, y = r() * H, s = 22 + r() * 22;
    ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.beginPath(); ctx.arc(x + 6, y + 6, s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.tree; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.beginPath(); ctx.arc(x - s / 3, y - s / 3, s / 2, 0, Math.PI * 2); ctx.fill();
  }
  // Raster mit Koordinaten
  ctx.strokeStyle = pal.line; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += T) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += T) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  ctx.fillStyle = o.style === "nacht" ? "#a8f3ff" : "rgba(0,0,0,0.55)"; ctx.font = "11px sans-serif";
  for (let x = 0; x < gw; x++) ctx.fillText(String.fromCharCode(65 + (x % 26)), x * T + 3, 12);
  for (let y = 1; y < gh; y++) ctx.fillText(String(y + 1), 3, y * T + 12);
  drawLabels(ctx, labels, st, o.style);
  return labels;
}

// ---------- Beschriftung, Rahmen, Kompass ----------
function drawLabels(ctx, labels, st, style, plain) {
  for (const l of labels) {
    const font = `${l.italic ? "italic " : ""}${l.bold ? "bold " : ""}${l.size}px ${st.font}`;
    ctx.font = font;
    let text = l.text;
    if (l.spaced) text = text.split("").join(String.fromCharCode(8202));
    const w = ctx.measureText(text).width;
    const x = l.center ? l.x - w / 2 : l.x;
    if (l.bg) { ctx.fillStyle = style === "nacht" ? "rgba(4,17,28,0.8)" : "rgba(255,250,235,0.8)"; ctx.fillRect(x - 4, l.y - l.size, w + 8, l.size + 6); }
    if (!plain && style !== "nacht") { ctx.strokeStyle = style === "atlas" ? "rgba(255,255,255,0.8)" : withAlpha(st.bg, 0.85); ctx.lineWidth = 3.5; ctx.lineJoin = "round"; ctx.strokeText(text, x, l.y); }
    ctx.fillStyle = l.faint ? withAlpha(st.label, 0.55) : st.label;
    ctx.fillText(text, x, l.y);
  }
}

function finish(ctx, r, o, st) {
  // Titelkartusche
  if (o.title) {
    ctx.font = `bold 30px ${st.font}`;
    const w = ctx.measureText(o.title).width + 50;
    const x = 40, y = 34;
    ctx.fillStyle = o.style === "nacht" ? "rgba(4,17,28,0.85)" : withAlpha(st.bg === "#9cc4e4" ? "#f4efe1" : st.bg, 0.92);
    ctx.strokeStyle = o.style === "nacht" ? st.ink : st.ink; ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, 54); ctx.strokeRect(x, y, w, 54); ctx.strokeRect(x + 4, y + 4, w - 8, 46);
    ctx.fillStyle = o.style === "nacht" ? "#a8f3ff" : st.label; ctx.fillText(o.title, x + 25, y + 38);
  }
  if (!["dungeon", "battle"].includes(o.type)) compass(ctx, W - 90, H - 100, 42, st, o.style);
  // Maßstab
  if (o.type !== "battle") {
    const unit = { welt: "500 km", insel: "100 km", region: "50 km", stadt: "200 m", dungeon: "5 Felder = 7,5 m" }[o.type];
    ctx.strokeStyle = o.style === "nacht" ? st.ink : st.ink; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2;
    const x = 40, y = H - 40, len = o.type === "dungeon" ? 125 : 140;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.moveTo(x + len, y - 6); ctx.lineTo(x + len, y + 6); ctx.stroke();
    ctx.font = `13px ${st.font}`; ctx.fillStyle = o.style === "nacht" ? "#a8f3ff" : o.type === "dungeon" && o.style !== "druck" ? "#ffffff" : st.label; ctx.fillText(unit, x, y - 10);
  }
  // Rahmen
  ctx.strokeStyle = o.style === "nacht" ? "rgba(77,225,255,0.8)" : st.ink;
  ctx.lineWidth = 4; ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.lineWidth = 1; ctx.strokeRect(16, 16, W - 32, H - 32);
  if (o.style === "pergament" || o.style === "aquarell") vignette(ctx);
  if (o.style === "nacht") scanlines(ctx);
}

function compass(ctx, x, y, s, st, style) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = style === "nacht" ? "#4de1ff" : st.ink; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.62, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2, L = i % 2 ? s * 0.55 : s;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * L, Math.sin(a) * L);
    ctx.lineTo(Math.cos(a + 0.35) * s * 0.18, Math.sin(a + 0.35) * s * 0.18); ctx.lineTo(0, 0); ctx.closePath();
    i % 2 ? ctx.stroke() : ctx.fill();
  }
  ctx.font = `bold 16px ${st.font}`; ctx.fillText("N", -5, -s - 6);
  ctx.restore();
}

function vignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
  g.addColorStop(0, "rgba(90,60,20,0)"); g.addColorStop(1, "rgba(90,60,20,0.35)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function scanlines(ctx) {
  ctx.fillStyle = "rgba(77,225,255,0.04)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  ctx.strokeStyle = "rgba(77,225,255,0.07)"; ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 100) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 100) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}
function texture(ctx, r, style) {
  if (style === "nacht" || style === "druck") return;
  for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(80,60,30,${r() * 0.05})`; ctx.fillRect(r() * W, r() * H, 2 + r() * 6, 2 + r() * 6); }
}
function softBlur(ctx) {
  try { const img = ctx.getImageData(0, 0, W, H); ctx.filter = "blur(2px)"; ctx.putImageData(img, 0, 0); ctx.drawImage(ctx.canvas, 0, 0); ctx.filter = "none"; } catch { /* ältere Browser */ }
}

// ---------- Hilfsfunktionen ----------
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * (1 - amt))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distPolyline(x, y, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l));
    best = Math.min(best, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
  }
  return best;
}
