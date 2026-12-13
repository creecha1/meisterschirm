// Nebel des Krieges: Raster aus Zellen (1 = verdeckt, 0 = aufgedeckt), kompakt als Bits kodiert.
// Wird von der Spielleitung (Karten-Ansicht) und von der Spieleransicht benutzt.

export const CELL = 10; // Pixel pro Zelle bei 1400×1000 → 140×100 Zellen

export function createFog(width, height, covered = true) {
  const w = Math.ceil(width / CELL), h = Math.ceil(height / CELL);
  return { w, h, cells: new Uint8Array(w * h).fill(covered ? 1 : 0) };
}

/** Pinsel: Kreis um (x, y) in Kartenpixeln auf- (value 0) oder zudecken (value 1). Gibt true zurück, wenn sich etwas änderte. */
export function paint(fog, x, y, radiusCells, value) {
  const cx = x / CELL, cy = y / CELL, r = radiusCells;
  let changed = false;
  for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(fog.h - 1, Math.ceil(cy + r)); j++) {
    for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(fog.w - 1, Math.ceil(cx + r)); i++) {
      const dx = i + 0.5 - cx, dy = j + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) {
        const k = j * fog.w + i;
        if (fog.cells[k] !== value) { fog.cells[k] = value; changed = true; }
      }
    }
  }
  return changed;
}

/** Zum Senden: {w, h, bits: base64}. */
export function encodeFog(fog) {
  const bytes = new Uint8Array(Math.ceil(fog.cells.length / 8));
  fog.cells.forEach((v, i) => { if (v) bytes[i >> 3] |= 1 << (i & 7); });
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return { w: fog.w, h: fog.h, bits: btoa(s) };
}

export function decodeFog(enc) {
  const s = atob(enc.bits), cells = new Uint8Array(enc.w * enc.h);
  for (let i = 0; i < cells.length; i++) cells[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return { w: enc.w, h: enc.h, cells };
}

/**
 * Zeichnet den Nebel über eine Karte der Größe width×height.
 * mode "sl": halbdurchsichtiger Schleier (Spielleitung sieht darunter), "spieler": undurchsichtig.
 */
export function drawFog(ctx, fog, width, height, mode = "spieler") {
  const small = document.createElement("canvas");
  small.width = fog.w; small.height = fog.h;
  const sctx = small.getContext("2d"), img = sctx.createImageData(fog.w, fog.h);
  const [r, g, b, a] = mode === "sl" ? [40, 48, 70, 150] : [10, 10, 16, 255];
  fog.cells.forEach((v, i) => { if (v) { img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = a; } });
  sctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, width, height); // Hochskalieren mit Glättung → weiche Ränder
  if (mode === "spieler") {
    // leichte Wolkenstruktur, damit der Nebel nicht wie ein schwarzes Loch wirkt
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 60; i++) {
      const x = ((i * 9301 + 49297) % 233280) / 233280 * width, y = ((i * 4096 + 150889) % 714025) / 714025 * height;
      const rad = 60 + (i % 7) * 25, gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, "#5a5f78"); gr.addColorStop(1, "rgba(90,95,120,0)");
      ctx.fillStyle = gr; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  ctx.restore();
}
