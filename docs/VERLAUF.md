# Projektverlauf & Übergabe

Dieses Dokument fasst die bisherige Entwicklung zusammen. Die App ist in einer Claude-Code-Sitzung entstanden,
ursprünglich im Repository `whitelist-adblock` (Ordner `spielleiter/`, Branch `claude/nice-wright-5rcdfy`).
Seit Dezember 2026 hat sie dieses eigene Repository.

## Der ursprüngliche Auftrag

> Eine Web-App über GitHub, die mir das Leben als Gamemaster bei Pen & Paper immens vereinfacht und/oder mich
> ersetzen kann (Letzteres nach längerer Entwicklungszeit). Ich möchte sie mit Regelwerken und Gamebooks füttern können.
> Sie soll übersetzen, Karten von Landschaften in verschiedenen Stilen generieren und vielleicht Charakterbögen erstellen.
> Dafür muss sie mit Claude verbunden sein. Intensiv nach Vergleichbarem suchen, analysieren, was Spieler und
> Spielleitende brauchen, und notfalls eine ganze Kampagne simulieren, um herauszufinden, was gebraucht wird.

## Was bisher passiert ist

1. **Recherche** zu vergleichbaren Produkten (KI-SL, Co-SL, Open Source, Karten, Wikis, VTTs, deutsche Charakter-Tools).
   Ergebnis und Quellen: [ANALYSE.md](ANALYSE.md). Die Reddit-Recherche über Klint fiel aus (keine Credits mehr).
2. **Bedarfsanalyse und simulierte Kampagne** (5 Sitzungen, 4 Spieler, W20-System) → priorisierte Anforderungen (P1–P3), siehe ANALYSE.md.
3. **v0.1 gebaut**: alle P1/P2-Funktionen plus KI-Spielleitung (Beta). Siehe README.
4. **Getestet** mit Playwright im Browser, mit simulierten Claude-Antworten: alle Ansichten, PDF-Import, Suche, Karten in allen
   Typen/Stilen, Charaktergenerierung, Kampf, Log, Übersetzung, KI-Spielleitung. Ergebnis: keine Konsolenfehler.
   **Noch offen:** Test gegen die echte Claude-API mit einem echten Schlüssel.
5. **Umzug** in dieses Repository (Dezember 2026).
6. **v0.2 begonnen:** Knopf „⚔️ In den Kampf“ an jeder Assistenten-Antwort. Die KI liest Gegner mit Werten aus dem Text
   (ohne neue zu erfinden, fehlende Werte als „geschätzt“ markiert), man wählt sie in einem Dialog aus, und sie landen mit
   gewürfelter Initiative im Tracker. Getestet mit Playwright und simulierten Antworten.
7. **Drei Designs** (Fantasy, Lovecraft, Sci-Fi), umschaltbar in der Kopfleiste. Alle Farben liegen als CSS-Variablen
   in `css/app.css`; ein Design ist ein Block `:root[data-theme="…"]`. Keine externen Schriften (offline-fähig).
   Ein kleines Skript in `index.html` setzt das Design vor dem ersten Zeichnen (kein Aufblitzen).
8. **Glossar pro Regelsystem** (neue Ansicht 🔤). Mehrere Glossare, eins ist aktiv. Das aktive Glossar steht (gekürzt
   auf ~4000 Zeichen) im Systemprompt aller KI-Funktionen; die Übersetzung nutzt das gewählte Glossar vollständig.
   Begriffe per Hand, als eingefügte Liste (`Original = Übersetzung (Notiz)`, Excel-Spalten, CSV) oder als KI-Vorschlag
   aus Stichproben eines Buchs. CSV-Export mit `;` für deutsches Excel. Das alte Einzel-Glossarfeld wird beim Start
   einmalig als Glossar „Allgemein“ übernommen. Getestet mit Playwright und simulierten Antworten.
9. **Handout-Generator** (neue Ansicht ✉️). Sechs Arten: Brief mit Siegel, Steckbrief, Zeitung (zweispaltig),
   Telegramm, Tagebuchseite, Terminal/Datapad (mit [ZENSIERT]-Balken). Claude liefert nur die Felder als JSON
   (kopf, datum, titel, untertitel, text, unterschrift, fusszeile); gezeichnet wird im Canvas mit gealtertem Papier.
   Option „Nur Spielerwissen“ verbietet Geheimnisse aus dem Gedächtnis. Bezug auf einen Gedächtnis-Eintrag möglich.
   Handschrift nutzt Systemschriften (Segoe Script, Bradley Hand …); fehlen sie (z. B. Android), erscheint Serifenschrift.
   **Damit ist v0.2 vollständig.**

## Offene Hindernisse

- **Echter API-Test:** In Cloud-Sitzungen lässt sich ein Claude-API-Schlüssel nicht als Netzwerk-Geheimnis hinterlegen,
  nur als Umgebungsvariable (für alle Sitzungen der Umgebung lesbar). Eine eigene Umgebung „meisterschirm“ ist angelegt.
  Alternativ testet man lokal im eigenen Browser.
- **GitHub Pages:** Das Repository ist privat. Pages für private Repos braucht einen bezahlten GitHub-Plan,
  sonst das Repo öffentlich machen. Einschalten nur über die Repo-Einstellungen (aus der Sitzung heraus gesperrt).

## Technische Entscheidungen

- Rein statisch (GitHub Pages), keine Build-Schritte. Daten lokal in IndexedDB, Export/Import als JSON.
- Claude-API direkt aus dem Browser mit dem eigenen Schlüssel des Nutzers (`dangerouslyAllowBrowser`).
  Das SDK ist als `vendor/anthropic-sdk.mjs` gebündelt (@anthropic-ai/sdk 1.20.0, esbuild), pdf.js 6.5.438 in `vendor/`.
- Standardmodell `claude-opus-5-5` mit adaptivem Denken. Effort ist einstellbar. Bei Ablehnung springt serverseitig ein
  Ersatzmodell ein (`fallbacks: "default"`, nur bei Modellen, die das unterstützen).
- Regelsuche lokal per BM25 über Abschnitte mit Seitenzahl. Nur die Treffer gehen an Claude.
- Karten werden prozedural im Canvas gezeichnet (Rauschen, Quantil-Schwellen, Flüsse, Städte, Straßen). Claude liefert
  Parameter, Namen und Legende als JSON. Echte KI-Bilder sind mit der Claude-API nicht möglich.

## Fahrplan (nächste Schritte)

1. Test mit echtem API-Schlüssel, Feinschliff der Prompts.
2. ~~v0.2: Statblöcke in den Kampf, Glossar pro System, Handout-Generator~~ (erledigt).
3. v0.3: Spieleransicht auf zweitem Gerät, Karten mit Nebel des Krieges.
4. v0.4: Sprachein- und -ausgabe am Tisch, KI-SL mit Szenengedächtnis und Spoiler-Schutz.
5. Später: optionaler Proxy-Server, Sync zwischen Geräten, Anbindung eines Bildgenerators.
