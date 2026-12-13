// Kostenzähler: rechnet jede KI-Antwort anhand von usage (Tokens) und Preisliste ab.
// Das Guthaben ist eine Schätzung: Die API bietet keine Abfrage des Kontostands – der Nutzer trägt ihn ein,
// die App zieht die seitdem berechneten Kosten ab.
import { state, save } from "./store.js";

/** US-Dollar pro 1 Mio. Tokens (Stand Nov. 2026). cacheRead für zwischengespeicherte Eingabe. */
export const PRICES = {
  "claude-opus-5-5": { in: 4, out: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { in: 2, out: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01, longIn: 0.5, longOut: 2.5, longFrom: 100000 },
  "claude-fable-5-2": { in: 8, out: 40, cacheRead: 0.2 },
  // mögliche Ersatzmodelle bei serverseitigem Fallback
  "claude-opus-5": { in: 5, out: 25, cacheRead: 0.5 },
  "claude-opus-4-8": { in: 5, out: 25, cacheRead: 0.5 },
  "claude-sonnet-5": { in: 2, out: 10, cacheRead: 0.2 },
  "claude-fable-5-1": { in: 10, out: 50, cacheRead: 1 },
};
/** US-Dollar je Websuche (Recherche). */
export const SEARCH_USD = 0.01;
export const BILLING_URL = "https://console.anthropic.com/settings/billing";

const priceFor = (model) => PRICES[model] || PRICES[Object.keys(PRICES).find((k) => model?.startsWith(k))] || null;

/** Kosten einer Antwort in USD aus usage. */
export function costOf(model, u = {}) {
  const p = priceFor(model) || PRICES["claude-opus-5-5"];
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  const promptTotal = inTok + (u.cache_read_input_tokens || 0);
  const long = p.longFrom && promptTotal > p.longFrom;
  const pin = long ? p.longIn : p.in, pout = long ? p.longOut : p.out;
  const searches = u.server_tool_use?.web_search_requests || 0; // Websuche: 10 $ je 1.000 Suchen
  return (inTok * pin + (u.cache_read_input_tokens || 0) * p.cacheRead + (u.output_tokens || 0) * pout) / 1e6 + searches * SEARCH_USD;
}

let sessionUsd = 0;
const listeners = new Set();
export const onCost = (fn) => listeners.add(fn);
const notify = () => listeners.forEach((fn) => fn(summary()));
let warned = false;

const today = () => new Date().toISOString().slice(0, 10);

/** Nach jeder Antwort aufrufen (auch bei Ablehnung oder Abbruch durch Längenlimit – abgerechnet wird trotzdem). */
export function record(msg, { free = false } = {}) {
  if (!msg?.usage) return 0;
  const usd = free ? 0 : costOf(msg.model, msg.usage); // Gratis-Anbieter: nur Tokens zählen
  const c = state.costs;
  c.total += usd;
  c.calls += 1;
  c.days[today()] = (c.days[today()] || 0) + usd;
  const m = msg.model || "unbekannt";
  c.models[m] = c.models[m] || { usd: 0, calls: 0, in: 0, out: 0 };
  c.models[m].usd += usd; c.models[m].calls += 1;
  c.models[m].in += (msg.usage.input_tokens || 0) + (msg.usage.cache_read_input_tokens || 0) + (msg.usage.cache_creation_input_tokens || 0);
  c.models[m].out += msg.usage.output_tokens || 0;
  sessionUsd += usd;
  save();
  notify();
  return usd;
}

/** Geschätztes Restguthaben oder null, wenn keins eingetragen ist. */
export function balanceLeft() {
  const b = state.costs.balance;
  if (!b || typeof b.amount !== "number") return null;
  return b.amount - (state.costs.total - b.spentAtSet);
}

export function setBalance(amount) {
  state.costs.balance = amount == null ? null : { amount, spentAtSet: state.costs.total, setAt: Date.now() };
  warned = false;
  save(); notify();
}

export function summary() {
  const c = state.costs, d = today(), month = d.slice(0, 7);
  const monthUsd = Object.entries(c.days).filter(([k]) => k.startsWith(month)).reduce((a, [, v]) => a + v, 0);
  const left = balanceLeft();
  const low = left != null && left < (c.warnAt ?? 2);
  return { session: sessionUsd, today: c.days[d] || 0, month: monthUsd, total: c.total, calls: c.calls, models: c.models, left, low, warnAt: c.warnAt ?? 2 };
}

/** Einmalige Warnung pro Unterschreitung (wird von der App angezeigt). */
export function shouldWarn() {
  const s = summary();
  if (s.low && !warned) { warned = true; return true; }
  if (!s.low) warned = false;
  return false;
}

export function resetCosts() {
  const keep = { warnAt: state.costs.warnAt };
  state.costs = { total: 0, calls: 0, days: {}, models: {}, balance: null, ...keep };
  sessionUsd = 0; warned = false;
  save(); notify();
}

export function usd(v) {
  const digits = Math.abs(v) < 1 ? 3 : 2;
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: digits }).format(v);
}
