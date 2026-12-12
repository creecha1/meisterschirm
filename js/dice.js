// Würfel: unterstützt 1W20, 2d6+3, 4W6kh3 (die höchsten 3 behalten), 2W20kl1 (niedrigsten behalten), 3W6!, Summen wie 1W8+1W6+2
export function rand(n) {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return (a[0] % n) + 1;
}

export function roll(expr) {
  const src = String(expr).replace(/\s+/g, "").toLowerCase().replace(/w/g, "d");
  if (!src) throw new Error("Leerer Wurf");
  const terms = src.match(/[+-]?[^+-]+/g);
  if (!terms) throw new Error("Unbekannter Ausdruck");
  let total = 0;
  const parts = [];
  for (const raw of terms) {
    const sign = raw.startsWith("-") ? -1 : 1;
    const t = raw.replace(/^[+-]/, "");
    const m = t.match(/^(\d*)d(\d+|%)(!)?(?:(kh|kl|k)(\d+))?$/);
    if (m) {
      const n = Math.min(Number(m[1] || 1), 200);
      const sides = m[2] === "%" ? 100 : Number(m[2]);
      if (!sides) throw new Error("Würfel ohne Seiten");
      let dice = [];
      for (let i = 0; i < n; i++) {
        let v = rand(sides), sum = v, guard = 0;
        while (m[3] && v === sides && guard++ < 20) { v = rand(sides); sum += v; }
        dice.push(sum);
      }
      let kept = dice.map((v, i) => ({ v, i, keep: true }));
      if (m[4]) {
        const k = Number(m[5]);
        const order = [...kept].sort((a, b) => (m[4] === "kl" ? a.v - b.v : b.v - a.v));
        order.forEach((d, idx) => (d.keep = idx < k));
      }
      const sum = kept.filter((d) => d.keep).reduce((s, d) => s + d.v, 0);
      total += sign * sum;
      parts.push({ term: (sign < 0 ? "-" : "") + t, dice: kept, sum: sign * sum, sides });
    } else if (/^\d+$/.test(t)) {
      total += sign * Number(t);
      parts.push({ term: (sign < 0 ? "-" : "+") + t, sum: sign * Number(t) });
    } else {
      throw new Error(`Unbekannter Teil: ${t}`);
    }
  }
  return { expr, total, parts };
}

export function describe(r) {
  return r.parts
    .map((p) =>
      p.dice
        ? `${p.term} [${p.dice.map((d) => (d.keep ? markCrit(d.v, p.sides) : `<s>${d.v}</s>`)).join(", ")}]`
        : p.term
    )
    .join(" ");
}
function markCrit(v, sides) {
  if (v === sides) return `<b class="krit">${v}</b>`;
  if (v === 1) return `<b class="patzer">${v}</b>`;
  return String(v);
}
