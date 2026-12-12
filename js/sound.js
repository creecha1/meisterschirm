// Klangkulisse: Musik (Dateien, Überblenden), Atmosphäre (im Browser erzeugt), Effekte (Dateien).
// Alles läuft über eine Web-Audio-Kette, damit Lautstärke auch auf iPhones regelbar ist.

export const MUSIC = [
  { id: "taverne", name: "🍺 Taverne", group: "Fantasy" },
  { id: "dorf", name: "🏡 Dorf & Reise", group: "Fantasy" },
  { id: "mystisch", name: "✨ Mystisch", group: "Fantasy" },
  { id: "spannung", name: "🕯️ Spannung", group: "Fantasy" },
  { id: "kampf", name: "⚔️ Kampf", group: "Fantasy" },
  { id: "grusel", name: "🐙 Grusel", group: "Lovecraft" },
  { id: "finsternis", name: "🌑 Finsternis", group: "Lovecraft" },
  { id: "scifi-erkundung", name: "🛰️ Erkundung", group: "Sci-Fi" },
  { id: "scifi-kampf", name: "🚀 Gefecht", group: "Sci-Fi" },
];

export const AMBIENCE = [
  { id: "regen", name: "🌧️ Regen" },
  { id: "wind", name: "🌬️ Wind" },
  { id: "feuer", name: "🔥 Lagerfeuer" },
  { id: "brandung", name: "🌊 Brandung" },
  { id: "droehnen", name: "🕳️ Dröhnen" },
  { id: "herz", name: "🫀 Herzschlag" },
  { id: "schiff", name: "🛸 Raumschiff" },
];

/** Fertige Szenen: Musik + Atmosphären auf einen Knopf. */
export const SCENES = [
  { name: "🍺 Abend in der Taverne", music: "taverne", ambience: ["feuer"] },
  { name: "🌲 Reise durch den Wald", music: "dorf", ambience: ["wind"] },
  { name: "⛈️ Gewitternacht", music: "spannung", ambience: ["regen", "wind"] },
  { name: "⚔️ Schlacht", music: "kampf", ambience: [] },
  { name: "🏴‍☠️ An der Küste", music: "mystisch", ambience: ["brandung", "wind"] },
  { name: "🐙 Die Gruft", music: "grusel", ambience: ["droehnen", "herz"] },
  { name: "🌑 Etwas lauert", music: "finsternis", ambience: ["droehnen"] },
  { name: "🛰️ Brücke des Schiffs", music: "scifi-erkundung", ambience: ["schiff"] },
  { name: "🚨 Roter Alarm", music: "scifi-kampf", ambience: ["schiff"] },
];

export const EFFECTS = [
  { id: "tuer-auf", name: "🚪 Tür auf" }, { id: "tuer-zu", name: "🚪 Tür zu" }, { id: "knarren", name: "🪵 Knarren" },
  { id: "schritte", name: "👣 Schritte" }, { id: "schwert-ziehen", name: "🗡️ Schwert ziehen" }, { id: "schwerthieb", name: "⚔️ Hieb" },
  { id: "muenzen", name: "🪙 Münzen" }, { id: "schloss", name: "🔒 Schloss" }, { id: "ketten", name: "⛓️ Ketten" },
  { id: "zauber", name: "🪄 Zauber" }, { id: "feuerzauber", name: "🔥 Feuerzauber" }, { id: "gong", name: "🔔 Gong" },
  { id: "bruellen", name: "🐉 Brüllen" }, { id: "riese", name: "👹 Riese" }, { id: "geist", name: "👻 Geist" },
  { id: "explosion", name: "💥 Explosion" }, { id: "schuss", name: "🔫 Schuss" }, { id: "seltsam", name: "👽 Seltsam" },
  { id: "maschine", name: "⚙️ Maschine" }, { id: "donner", name: "⛈️ Donner", synth: true }, { id: "alarm", name: "🚨 Alarm", synth: true },
];

let ctx, master, bus, meter;
const vol = { musik: 0.6, atmo: 0.5, fx: 0.8 };
const listeners = new Set();
let onError = () => {};
/** Rückmeldung, wenn der Browser das Abspielen verweigert (z. B. iPhone ohne Tipp). */
export const setErrorHandler = (fn) => (onError = fn);
export const onChange = (fn) => listeners.add(fn);
const notify = () => listeners.forEach((fn) => fn(status()));

function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    meter = ctx.createAnalyser(); meter.fftSize = 2048; master.connect(meter);
    bus = {};
    for (const k of ["musik", "atmo", "fx"]) { bus[k] = ctx.createGain(); bus[k].gain.value = vol[k]; bus[k].connect(master); }
    bus.duck = ctx.createGain(); bus.duck.connect(bus.musik);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** Im Klick-Handler aufrufen, damit spätere (asynchrone) Wiedergabe erlaubt ist. */
export function unlock() { audio(); }

export function setVolume(kind, v) {
  vol[kind] = v;
  if (bus) bus[kind].gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}
export const getVolume = (kind) => vol[kind];

// ---------- Musik ----------
let music = null; // { id, el, gain }
const FADE = 2;

/**
 * Spielt ein Musikstück. `src` für eigene Dateien (Object-URL).
 * toggle: erneuter Aufruf mit demselben Stück stoppt (für Knöpfe); false für KI und Szenen.
 */
export function playMusic(id, { src, toggle = true } = {}) {
  audio();
  if (music?.id === id) return toggle ? stopMusic() : undefined;
  stopMusic();
  const el = new Audio(src || `audio/musik/${id}.mp3`);
  el.loop = true; el.preload = "auto";
  const node = ctx.createMediaElementSource(el);
  const gain = ctx.createGain(); gain.gain.value = 0;
  node.connect(gain); gain.connect(bus.duck);
  gain.gain.setTargetAtTime(1, ctx.currentTime, FADE / 3);
  el.play().catch((e) => { if (music?.el === el) { music = null; notify(); } onError(e); });
  music = { id, el, gain };
  notify();
}

export function stopMusic() {
  if (!music) return;
  const { el, gain } = music;
  gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
  setTimeout(() => { el.pause(); el.src = ""; }, FADE * 1000);
  music = null;
  notify();
}

// ---------- Effekte ----------
const buffers = {};
async function loadBuffer(id, src) {
  if (!buffers[id]) buffers[id] = fetch(src || `audio/fx/${id}.mp3`).then((r) => r.arrayBuffer()).then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)));
  return buffers[id];
}

function duck() {
  const g = bus.duck.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(0.35, t, 0.05); g.setTargetAtTime(1, t + 1.2, 0.4);
}

export async function playEffect(id, { src } = {}) {
  audio();
  duck();
  const e = EFFECTS.find((x) => x.id === id);
  if (e?.synth) return SYNTH_FX[id]();
  let buf;
  try { buf = await loadBuffer(id, src); } catch (err) { delete buffers[id]; return onError(err); }
  const s = ctx.createBufferSource(); s.buffer = buf; s.connect(bus.fx); s.start();
}

export function preloadEffects() { audio(); EFFECTS.filter((e) => !e.synth).forEach((e) => loadBuffer(e.id).catch(() => {})); }

// ---------- Rauschen & Synthese ----------
function noiseBuffer(type = "white", seconds = 4) {
  const n = ctx.sampleRate * seconds, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (type === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else if (type === "pink") { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    else d[i] = w;
  }
  return b;
}
const noiseCache = {};
function noise(type) {
  const s = ctx.createBufferSource();
  s.buffer = noiseCache[type] ||= noiseBuffer(type);
  s.loop = true; s.start();
  return s;
}
const filter = (type, freq, Q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q; return f; };
const gainNode = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
function lfo(rate, depth, target) { const o = ctx.createOscillator(), g = gainNode(depth); o.frequency.value = rate; o.connect(g); g.connect(target); o.start(); return o; }
const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes.at(-1); };

/** Jede Atmosphäre baut ihren Graphen an `out` und gibt eine Stopp-Funktion zurück. */
const SYNTH_AMBIENCE = {
  regen(out) {
    const n = noise("pink"), hp = filter("highpass", 900), lp = filter("lowpass", 7000), g = gainNode(0.55);
    chain(n, hp, lp, g, out);
    const n2 = noise("brown"), lp2 = filter("lowpass", 400), g2 = gainNode(0.25); chain(n2, lp2, g2, out);
    return () => { n.stop(); n2.stop(); };
  },
  wind(out) {
    const n = noise("pink"), bp = filter("bandpass", 450, 0.9), g = gainNode(0.6);
    chain(n, bp, g, out);
    const l1 = lfo(0.09, 250, bp.frequency), l2 = lfo(0.13, 0.35, g.gain);
    return () => { n.stop(); l1.stop(); l2.stop(); };
  },
  feuer(out) {
    const n = noise("brown"), lp = filter("lowpass", 500), g = gainNode(0.7);
    chain(n, lp, g, out);
    const crackle = () => {
      const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseCache.white ||= noiseBuffer("white");
      const hp = filter("highpass", 1500 + Math.random() * 3000), cg = gainNode(0);
      chain(s, hp, cg, out);
      cg.gain.setValueAtTime(0.25 + Math.random() * 0.5, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.02 + Math.random() * 0.05);
      s.start(t, Math.random() * 3, 0.1);
    };
    const iv = setInterval(() => { if (Math.random() < 0.55) crackle(); if (Math.random() < 0.15) crackle(); }, 90);
    return () => { n.stop(); clearInterval(iv); };
  },
  brandung(out) {
    const n = noise("pink"), lp = filter("lowpass", 1100), g = gainNode(0.4);
    chain(n, lp, g, out);
    const l1 = lfo(0.085, 0.38, g.gain), l2 = lfo(0.085, 500, lp.frequency);
    return () => { n.stop(); l1.stop(); l2.stop(); };
  },
  droehnen(out) {
    const lp = filter("lowpass", 220), g = gainNode(0.32); chain(lp, g, out);
    const os = [55, 55.6, 82.4, 27.5].map((f, i) => { const o = ctx.createOscillator(); o.type = i === 3 ? "sine" : "sawtooth"; o.frequency.value = f; o.connect(lp); o.start(); return o; });
    const l = lfo(0.05, 120, lp.frequency);
    const n = noise("brown"), ng = gainNode(0.25); chain(n, ng, out);
    return () => { os.forEach((o) => o.stop()); l.stop(); n.stop(); };
  },
  herz(out) {
    const beat = (t, v) => {
      const o = ctx.createOscillator(), g = gainNode(0); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.15);
      chain(o, g, out); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.start(t); o.stop(t + 0.25);
    };
    const tick = () => { const t = ctx.currentTime + 0.05; beat(t, 1); beat(t + 0.28, 0.7); };
    tick(); const iv = setInterval(tick, 950);
    return () => clearInterval(iv);
  },
  schiff(out) {
    const n = noise("brown"), lp = filter("lowpass", 160), g = gainNode(0.9); chain(n, lp, g, out);
    const hum = [60, 120, 180].map((f, i) => { const o = ctx.createOscillator(), og = gainNode([0.12, 0.05, 0.02][i]); o.frequency.value = f; chain(o, og, out); o.start(); return o; });
    const air = noise("white"), bp = filter("bandpass", 2500, 2), ag = gainNode(0.03); chain(air, bp, ag, out);
    return () => { n.stop(); air.stop(); hum.forEach((o) => o.stop()); };
  },
};

const SYNTH_FX = {
  donner() {
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseCache.brown ||= noiseBuffer("brown");
    const lp = filter("lowpass", 900), g = gainNode(0); chain(s, lp, g, bus.fx);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.6, t + 0.08); g.gain.exponentialRampToValueAtTime(0.4, t + 1.2); g.gain.exponentialRampToValueAtTime(0.001, t + 4);
    lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(200, t + 3);
    s.start(t, Math.random()); s.stop(t + 4.2);
  },
  alarm() {
    const t = ctx.currentTime, o = ctx.createOscillator(), g = gainNode(0.25); o.type = "square"; chain(o, filter("lowpass", 2000), g, bus.fx);
    for (let i = 0; i < 3; i++) { o.frequency.setValueAtTime(880, t + i * 0.6); o.frequency.linearRampToValueAtTime(620, t + i * 0.6 + 0.5); }
    g.gain.setValueAtTime(0.25, t + 1.75); g.gain.linearRampToValueAtTime(0, t + 1.8);
    o.start(t); o.stop(t + 1.85);
  },
};

const ambience = new Map(); // id -> { stop, gain }
export function toggleAmbience(id) {
  audio();
  if (ambience.has(id)) {
    const a = ambience.get(id); ambience.delete(id);
    a.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    setTimeout(() => { a.stop(); a.gain.disconnect(); }, 1600);
  } else {
    const g = gainNode(0); g.connect(bus.atmo);
    const stop = SYNTH_AMBIENCE[id](g);
    g.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
    ambience.set(id, { stop, gain: g });
  }
  notify();
}

/** Setzt die Atmosphären genau auf diese Liste (an/aus nach Bedarf). */
export function setAmbience(ids) {
  const want = new Set(ids.filter((id) => SYNTH_AMBIENCE[id]));
  for (const id of [...ambience.keys()]) if (!want.has(id)) toggleAmbience(id);
  for (const id of want) if (!ambience.has(id)) toggleAmbience(id);
}

/** Szene anwenden: Musik (oder null = aus) und Atmosphären. */
export function setScene({ music: m, ambience: a = [], src } = {}) {
  if (m) playMusic(m, { src, toggle: false }); else stopMusic();
  setAmbience(a);
}

export function stopAll() {
  stopMusic();
  for (const id of [...ambience.keys()]) toggleAmbience(id);
  notify();
}

export function status() {
  return { music: music?.id || null, ambience: [...ambience.keys()], playing: !!music || ambience.size > 0 };
}

/** Aktueller Pegel (RMS, 0–1) – für Anzeige und Tests. */
export function level() {
  if (!meter) return 0;
  const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d);
  return Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length);
}
