# Meisterschirm – dein Co-Spielleiter für Pen & Paper

Web-App (läuft im Browser, auch auf dem Handy), die Spielleitenden Arbeit abnimmt – und in einer Beta-Funktion selbst leiten kann.
Alle Daten bleiben lokal im Browser. Die KI-Funktionen nutzen die Claude-API mit deinem eigenen API-Schlüssel.

Hintergrund, Marktanalyse, simulierte Kampagne und Fahrplan: [docs/ANALYSE.md](docs/ANALYSE.md)

## Funktionen (v0.1)

| Bereich | Was es kann |
|---|---|
| 🏰 **Kampagnen** | Eine Kampagne besteht aus einem oder mehreren **Abenteuern** (Reiter „Abenteuer“): jedes mit eigenem Orakel-Plan, eigenen Dokumenten und einem Rückblick; spätere Abenteuer können auf frühere aufbauen. Startseite mit **allen Kampagnen** (oben wählbar, „＋ Neue Kampagne“: leer, mit dem Orakel oder aus einem Gamebook). Jede Kampagne hat eigene Welt, Sitzungen, Log, Chat, Charaktere, Handouts, Kampf und Orakel-Plan; Bibliothek, Glossare und Einstellungen gelten für alle. Reiter **Übersicht** mit **„▶ Weiterspielen“** (öffnet die nächste Sitzung mit Rückblick und Vorlesetexten), **Sitzungen** (Plan, Ausarbeitung, Log und Zusammenfassung je Sitzung; „Sitzung beenden“ schreibt die Zusammenfassung und schlägt Änderungen an der Welt vor), **Welt** (NSCs, Orte, Fraktionen, Fäden, Gegenstände – das, was die KI über die Kampagne weiß; ✍️ eigene, ✨ von der KI), **Spieler** (auch aus anderer Kampagne kopieren), **Material**, **Notizen**. Einzeln als Datei sichern und importieren. |
| 🧙 **SL-Assistent** | Chat, der deine Bücher durchsucht und **Regeln mit Seitenangabe zitiert**. Schnell-Generatoren: NSC, Taverne/Laden, Ort, Gegner mit Werten, Beute, Namen, Gerüchte, Wendungen, Wetter & Reise. Enthält eine Antwort neue NSCs, Orte oder Fäden, **fragt die KI „📥 In die Kampagne übernehmen?“** – einzeln abwählbar, nichts landet ungefragt in der Welt. Ergebnisse lassen sich außerdem mit einem Klick ins Log oder – bei Gegnern mit Werten – **direkt in den Kampf-Tracker** übernehmen. |
| 📚 **Bibliothek** | Regelwerke & Gamebooks als PDF/TXT/MD/HTML laden, mit Rollen (Grundregelwerk, Erweiterung, Hausregeln, Abenteuer …). **Eingescannte PDFs** erkennt die App und liest sie auf Wunsch per KI (Probe, Kostenschätzung, Pause/Fortsetzen). Lokale Volltextsuche, „Frag das Buch“ und KI-Überblick. In der Kampagne unter **Dokumente** verknüpfst du die Bücher, in denen die KI suchen soll. |
| 🗺️ **Karten** | Welt, Inselreich, Region, Stadt, Dungeon, Battlemap mit Raster. 5 Stile: Pergament, Farbiger Atlas, Aquarell, Hologramm/Sci-Fi, druckfreundlich. Die KI gestaltet und beschriftet nach deiner Beschreibung und erzeugt eine Legende mit Spielaufhängern. Export als PNG. |
| ✉️ **Handouts** | Briefe mit Siegel, Steckbriefe, Zeitungen, Telegramme (1920er), Tagebuchseiten und Terminal-Logs. Die KI schreibt den Inhalt passend zur Kampagne, auf Wunsch **ohne Spoiler**; der Browser zeichnet ein gealtertes Dokument. Als PNG speichern, drucken, ablegen oder ins Gedächtnis übernehmen. |
| 🛡️ **Charaktere** | Bogen-Vorlage **aus dem geladenen Regelwerk ableiten**, Charakter aus einem Konzept erzeugen, bearbeiten, drucken, als JSON exportieren. |
| 🔮 **Orakel** | Arbeitet aus deinem Regelwerk eine **ganze Kampagne** aus: Session Zero (Länge vom One-Shot bis zum Epos, Gruppe, Gewichtung, Tabus), **fünf zum System passende Grundstimmungen** zur Wahl (mischbar), drei Kampagnenideen, Kampagnenbibel mit Geheimnis, Gegenspieler-Zeitleiste, Fraktionen, Orten und NSCs, dann der Sitzungsplan mit Szenen, Hinweisen (Drei-Hinweis-Regel), Begegnungen mit Werten aus dem Buch und Cliffhangern. Danach im Reiter **Ausarbeitung** die ganze Kampagne spielfertig: pro Sitzung Rückblick, **Vorlesetexte** für jede Szene (vorlesen lassen oder den Spielern zeigen), Infos für die SL, Proben mit Schwierigkeit, NSC-Dialoge, fertige Handouts und Klangszenen, Schlusstext. **Kampagnenbuch** als Druckansicht (auch als PDF), Export als Markdown. Nach der Kampagnenbibel fragt das Orakel einmal, ob daraus eine **neue Kampagne** werden soll; Plan und Ausarbeitung landen dann automatisch dort, die Begegnungen auf Knopfdruck im Kampf. |
| 🎲 **Würfel & Kampf** | Würfel (`1W20+5`, `4W6kh3`, `2W20kl1`, `3W6!`), verdeckte Würfe. Initiative-Tracker mit LP, Rüstung, Zuständen und Runden. Die KI erzeugt Gegner mit Werten direkt in den Tracker. |
| 🎵 **Klangkulisse** | **Szenen auf einen Knopf** (z. B. „Gewitternacht“, „Die Gruft“, „Roter Alarm“, eigene speicherbar), Musik nach Stimmung mit Überblenden, kombinierbare Atmosphären (live im Browser erzeugt), 21 Soundeffekte (Tasten 1–9) und **eigene Klangdateien**. Die **KI-Spielleitung wechselt Musik und Geräusche passend zur Szene**. Freie Lizenzen, siehe `audio/QUELLEN.md`. |
| 📺 **Spieleransicht** | Spieler öffnen einen Link oder scannen den QR-Code (Handy, Tablet, zweiter Bildschirm) und sehen **nur, was du mit „📺 Zeigen“ freigibst**: Karten, Handouts, Vorlesetexte, Antworten des Assistenten und die Initiative (Gegner ohne Werte, nur „angeschlagen“, „schwer verletzt“ …). Karten mit **Nebel des Krieges**: mit Finger oder Maus aufdecken, live bei den Spielern. |
| 🔎 **Recherche** | Online suchen: **„✨ KI recherchiert“** – Claude sucht im Netz (Websuche der Claude-API, ca. 0,01 $ je Suche), bevorzugt offizielle Quellen und fasst mit **Quellenliste** zusammen; Ergebnis in die Notizen oder als Vorschlag in die Kampagne. Dazu **Direktsuche** (Google, DuckDuckGo, Reddit, YouTube, Wikipedia, Bilder, DriveThruRPG, nur Regelseiten des Systems) und **offizielle/freie Regelquellen** für D&D 5e, Pathfinder 2e, DSA, Cthulhu, Shadowrun, Savage Worlds. Das System wird aus der Kampagne erraten. |
| 📜 **Sitzungslog** | Schnelle Notizen pro Sitzung. Die KI schreibt „Was bisher geschah“ und schlägt neue NSCs und Fäden für die Welt vor. |
| 🌐 **Übersetzen** | Text oder ganze Buchabschnitte (seitenweise) mit **Glossar** für feste Begriffe. Export als Markdown. |
| 🔤 **Glossar** | **Ein Glossar pro Regelsystem** (z. B. „D&D 5e EN→DE“, „DSA 5“). Das aktive Glossar gilt für Übersetzung, Assistent, Generatoren und KI-Spielleitung. Begriffe von Hand, als eingefügte Liste oder CSV (Excel), oder **von der KI aus einem geladenen Regelwerk vorgeschlagen**. |
| 🎭 **KI-Spielleitung (Beta)** | Die KI leitet eine Szene, fordert Würfe als Knöpfe an, nutzt Regeln und Abenteuer aus der Bibliothek und schreibt die Ereignisse ins Log. |

**Drei Designs**, oben rechts umschaltbar: 🐉 Fantasy (Pergament & Holz), 🐙 Lovecraft (düster, grünlich, Vignette), 🚀 Sci-Fi (Neon-Cyan, Raster).
Die Wahl wird im Browser gemerkt; gedruckt wird immer hell.

Offline nutzbar (außer den KI-Funktionen) und als App installierbar (PWA).

## Einrichtung

1. App öffnen (GitHub Pages, siehe unten) → **Einstellungen**.
2. Claude-API-Schlüssel eintragen. Einen Schlüssel gibt es unter <https://console.anthropic.com/settings/keys>, abgerechnet wird nach Verbrauch.
3. Unter **Bibliothek** dein Regelwerk laden, unter **Kampagnen** eine Kampagne anlegen (oder das Orakel eine ausarbeiten lassen) – fertig.

Modell: Standard ist Claude Opus 5.5. Für große Übersetzungen ist Sonnet 5.5 oder Haiku 5.5 deutlich günstiger (Einstellungen).

**Kostenlos nutzen:** Unter **Einstellungen → KI-Anbieter → „Kostenlos / lokal“** lässt sich statt Claude ein Gratis-Anbieter
wählen: **OpenRouter** (Modelle mit „:free“, etwa 50 Anfragen/Tag), **Groq** (Gratisstufe mit Tageslimit, sehr schnell),
**Ollama** (eigener PC, unbegrenzt und privat) oder ein eigener OpenAI-kompatibler Server. Alle Funktionen laufen damit,
aber mit Tageslimits und schwächeren Modellen als Claude. Fast kostenlos und mit Claude-Qualität: Modell **Haiku 5.5**.

**Kosten im Blick:** Die App zählt mit, was jede KI-Antwort kostet (nach Tokens und Preisliste), Unter **Einstellungen → Kosten & Guthaben** stehen Sitzung, Tag, Monat, Gesamt und eine Aufstellung pro Modell.
Den Kontostand kann die API nicht abfragen: Trag nach dem Aufladen den Stand aus der Console ein, dann zeigt die App das
geschätzte Restguthaben und warnt, wenn es knapp wird. „Guthaben aufladen ↗“ öffnet die Abrechnung in der Console.

> **Sicherheit:** Der Schlüssel liegt nur im Browser des Geräts und wird direkt an api.anthropic.com geschickt.
> Nutze die App deshalb nur auf eigenen Geräten. Exporte enthalten den Schlüssel nicht.
> Für eine öffentliche Version mit fremden Nutzern bräuchte es später einen kleinen Server (Proxy).

## Veröffentlichen über GitHub Pages

Das Repository ist eine rein statische Seite ohne Build-Schritt. In den Repository-Einstellungen unter
**Pages** „Deploy from a branch“ → `main` / `(root)` wählen, dann läuft die App unter `https://<nutzer>.github.io/meisterschirm/`.
(`.nojekyll` ist nötig, weil Jekyll sonst den Ordner `vendor/` weglässt.)
Lokal testen: `python3 -m http.server` → <http://localhost:8000>.

## Aufbau

```
meisterschirm/
  index.html, css/app.css, sw.js, manifest.webmanifest, icon.svg
  js/app.js       Oberfläche & alle Ansichten
  js/ai.js        Claude-Anbindung (Streaming, JSON, Ersatzmodell bei Ablehnung)
  js/library.js   PDF-Import (pdf.js), Abschnitte, BM25-Suche
  js/maps.js      Prozeduraler Kartengenerator in 5 Stilen
  js/handouts.js  Handout-Generator (Canvas, 6 Arten)
  js/oracle.js    Orakel: Kampagnen-Ausarbeitung in Stufen
  js/campaigns.js Mehrere Kampagnen: Wechsel, Sitzungsstand, KI-Vorschläge für die Welt
  js/compat.js    Kostenlose/lokale Anbieter (OpenRouter, Groq, Ollama; OpenAI-kompatibel)
  js/costs.js     Kostenzähler (Preisliste, Guthaben-Schätzung)
  js/share.js     Spieleransicht – Seite der Spielleitung (BroadcastChannel + PeerJS/WebRTC)
  js/fog.js       Nebel des Krieges (Raster, Kodierung, Zeichnen)
  spieler.html, js/spieler.js  Seite für die Spieler
  js/sound.js     Klangkulisse (Web Audio: Musik, Atmosphäre, Effekte)
  audio/          Musik (CC BY 4.0) und Effekte (CC0), Quellen in audio/QUELLEN.md
  js/dice.js      Würfel-Parser
  js/glossary.js  Glossare pro Regelsystem (Import/Export, Prompt-Text)
  js/store.js     IndexedDB-Speicher
  vendor/         Claude-SDK (gebündelt) und pdf.js – mit Lizenzen
  docs/ANALYSE.md Markt- und Bedarfsanalyse, simulierte Kampagne, Fahrplan
```

## Rechtliches

Die Spieleransicht verbindet andere Geräte verschlüsselt per WebRTC. Für den Verbindungsaufbau wird der PeerJS-Server
(0.peerjs.com) und ein STUN-Server von Google benutzt; die Inhalte gehen direkt von Gerät zu Gerät oder, wenn das im Netzwerk
nicht klappt, verschlüsselt über einen Weiterleitungsserver von PeerJS. Ein Fenster im selben Browser braucht keinen Server.

Lade nur Bücher, die du besitzt, und nutze sie nur für deine eigene Runde. Die App lädt nichts hoch außer den
Textauszügen, die für eine Anfrage an die KI nötig sind.

## Impressum

Ersteller: Florian Nachtigal · privates, nicht-kommerzielles Projekt  
Kontakt: über die [Issues](https://github.com/creecha1/meisterschirm/issues) dieses Projekts.  
Meisterschirm steht mit keinem KI-Anbieter und keinem Verlag in Verbindung. Alle Daten bleiben auf dem Gerät der Nutzer;
was bei KI-Funktionen und Spieleransicht übertragen wird, steht in [impressum.html](impressum.html).
