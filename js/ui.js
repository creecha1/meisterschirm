// Kleine UI-Helfer: Escaping, Markdown, Toasts, Downloads.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Schlanker Markdown-Renderer (escaped zuerst, daher sicher). */
export function md(src) {
  const lines = esc(src || "").split("\n");
  let html = "", list = null, inCode = false, table = [];
  const inline = (t) =>
    t
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+?) S\. ?(\d+)\]/g, '<span class="quelle">$1 S. $2</span>');
  const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter((r) => !/^\|?\s*:?-{2,}/.test(r));
    // eigener Scrollbereich, damit breite Tabellen am Handy nicht die Seite verbreitern
    html += '<div class="md-tabelle"><table>' + rows.map((r, i) => "<tr>" + r.replace(/^\||\|$/g, "").split("|").map((c) => (i ? `<td>${inline(c.trim())}</td>` : `<th>${inline(c.trim())}</th>`)).join("") + "</tr>").join("") + "</table></div>";
    table = [];
  };
  for (const raw of lines) {
    const l = raw;
    if (l.trim().startsWith("```")) { closeList(); flushTable(); html += inCode ? "</pre>" : "<pre>"; inCode = !inCode; continue; }
    if (inCode) { html += l + "\n"; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) { closeList(); table.push(l.trim()); continue; } else flushTable();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { closeList(); const n = Math.min(m[1].length + 1, 5); html += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== "ul") { closeList(); html += "<ul>"; list = "ul"; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== "ol") { closeList(); html += "<ol>"; list = "ol"; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^&gt;\s?(.*)/))) { closeList(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
    else if (/^---+$/.test(l.trim())) { closeList(); html += "<hr>"; }
    else if (!l.trim()) { closeList(); }
    else { closeList(); html += `<p>${inline(l)}</p>`; }
  }
  closeList(); flushTable();
  if (inCode) html += "</pre>";
  return html;
}

export function toast(msg, kind = "info", ms = 3500) {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("weg"), ms);
  setTimeout(() => el.remove(), ms + 700);
}

export function download(name, content, type = "text/plain") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function errMsg(e) {
  const s = String(e?.message || e);
  if (/401|authentication|invalid x-api-key/i.test(s)) return "API-Schlüssel ungültig. Bitte in den Einstellungen prüfen.";
  if (/^429|\b429\b|rate.?limit/i.test(s)) return "Zu viele Anfragen – bitte kurz warten. Bei kostenlosen Anbietern ist eventuell das Tageslimit erreicht (Einstellungen → KI-Anbieter).";
  if (/credit|billing|balance/i.test(s)) return "Kein Guthaben auf dem API-Konto.";
  if (/Ollama nicht erreichbar|Keine Verbindung zu /.test(s)) return s.replace(/ \(Failed to fetch\)\.?/, "");
  if (/Failed to fetch|NetworkError/i.test(s)) return "Keine Verbindung zur KI (Internet prüfen).";
  return s;
}
