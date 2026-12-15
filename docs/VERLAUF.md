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
10. **Klangkulisse, Grundversion** (vorgezogen, neue Ansicht 🎵). Musik: 9 Stücke von Kevin MacLeod (incompetech.com,
    CC BY 4.0), 80 kbit/s, ca. 19 MB, werden gestreamt und nicht vorab offline gespeichert. Effekte: 19 Dateien aus
    CC0-Paketen von OpenGameArt (Kenney, artisticdude, rubberduck), zusammen ca. 200 KB, dazu Donner und Alarm synthetisch.
    Atmosphären werden mit der Web Audio API erzeugt (keine Dateien). Alle Quellen in `audio/QUELLEN.md`.
    Kenney.nl selbst blockiert automatische Downloads; dessen RPG-Paket kam vom Spiegel auf OpenGameArt.
11. **Klangkulisse komplett:** 9 fertige Szenen plus eigene (Musik + Atmosphären), eigene Klangdateien als Musik oder Effekt
    (Blob in IndexedDB `kv` unter `audio:<id>`, nicht im JSON-Export), und die KI-Spielleitung steuert per Marker
    `[STIMMUNG: id]`, `[ATMO: id, id]`, `[KLANG: id]` (abschaltbar, im Verlauf als kleine Hinweise angezeigt).
    Ton wird im Klick auf „Handeln“ freigeschaltet, damit die spätere KI-Antwort abspielen darf.
    Behoben: Die Klang-Ansicht hängte ihren Klick-Handler bei jedem Neuaufbau erneut an `main` (Knöpfe lösten mehrfach aus).
12. **Echte Aufnahmen für Regen und Lagerfeuer** (Wunsch: klangen synthetisch). CC0 von OpenGameArt: „AMB Rain Loop 1“
    (kresiek-the-furry) und „Fireplace Sound loop“ (pagdev). Auswahl per Spektrogramm (Tropfen bzw. Knistern als
    Einschwingvorgänge sichtbar; ein „Fire Loop“ war nur gleichmäßiges Fauchen). Zu nahtlosen Schleifen verarbeitet:
    Ende in Anfang überblendet, 0,2 s Umlauf-Polster vorn und hinten, `loopStart`/`loopEnd` in `js/sound.js` – so bleibt
    die Naht auch dann sauber, wenn ein MP3-Decoder Stille am Anfang einfügt. Naht rechnerisch und im Browser geprüft.
13. **Kostenzähler & Guthaben** (`js/costs.js`). Jede Antwort wird über `usage` und eine Preisliste abgerechnet
    (Preis des Modells, das tatsächlich geantwortet hat – wichtig beim serverseitigen Ersatzmodell; Haiku-Langprompt-Tarif,
    Cache-Lesen). Anzeige nur unter Einstellungen (in der Kopfleiste überlappte sie den Namen), bei knappem Guthaben ein kurzer Hinweis.
    Kopfleiste: Der Name läuft nie mehr unter den Design-Umschalter (gekürzt mit „…“ statt überdeckt), geprüft 320–1280 px in allen Designs. **Grenze der API:** Kontostand abfragen und Geld aufladen
14. **v0.3: Spieleransicht und Nebel des Krieges.** Neue Ansicht 📺 mit QR-Code/Link (`spieler.html#code`), Code bleibt
    über Neuladen gleich (`state.shareCode`), „Neuer Code“ macht alte Links ungültig. Transport (`js/share.js`):
    BroadcastChannel für Fenster im selben Browser (offline), PeerJS 1.5.5 (WebRTC, `vendor/peerjs.min.js`) für andere
    Geräte; Verbindungsaufbau über 0.peerjs.com, Inhalte direkt. Eigener PeerJS-Server über localStorage
    `ms-peer-server` möglich (so auch getestet: lokaler PeerServer, zwei getrennte Browser-Kontexte).
    Szenen: leer, bild (Handout), karte (+ Nebel), text (Assistent, freier Text), initiative (Gegner nur mit
    Zustandswort, keine LP/Werte; aktualisiert sich bei jeder Änderung im Tracker). Nebel (`js/fog.js`): 140×100 Zellen,
    als Bits base64 (~2 KB), Pinsel auf/zu, SL sieht Schleier, Spieler undurchsichtig; Updates gedrosselt (120 ms).
    Spieler-Seite speichert nichts, hält den Bildschirm wach, Vollbild-Knopf, verbindet sich selbst neu.
    Grenze: Nebel-Zustand der Karte geht beim Neuladen der App verloren (liegt nur im Speicher).
15. **Kostenlose KI-Anbieter** (Wunsch: KI ohne Kosten). Recherche Dez. 2026: Gemini-Gratisstufe sehr knapp und
    Eingaben werden für Google-Produkte genutzt; OpenRouter „:free“ ~50 Anfragen/Tag; Groq ~1.000 Anfragen bzw.
    ~200K Tokens/Tag (nur offene Modelle); WebLLM im Browser zu schwach/zu groß. Umgesetzt: Schalter
    `settings.provider` = "claude" | "compat" und `js/compat.js` (OpenAI-kompatible Chat Completions mit Streaming)
    mit Voreinstellungen OpenRouter, Groq, Ollama, eigener Server; Schlüssel/Modell/Adresse je Anbieter getrennt
    gespeichert, nie im Export. „Modelle laden“ (bei OpenRouter nur Gratis-Modelle). `<think>`-Abschnitte offener
    Modelle werden ausgeblendet. Kostenzähler: 0 $, Tokens werden gezählt. Claude-Weg unverändert.
    Nicht geprüft (Netz hier gesperrt): echte Antworten der Anbieter, CORS bei Groq, Ollama-Zugriff von https-Seiten
    (Chrome fragt nach Zugriff aufs lokale Netz, Safari kann blockieren).
    Nebenbei: `[hidden] { display: none !important }` global, weil display-Regeln das Attribut mehrfach aushebelten.
16. **🔮 Das Orakel, erste Version** (`js/oracle.js`, Wunsch: KI arbeitet aus dem Regelwerk eine ganze Kampagne aus).
    Stufen: Session Zero (Regelwerk + weitere Bücher, Länge One-Shot/Kurz/Kampagne/Epos, Sitzungen, Spieler, Stufe,
    Gewichtung Kampf/Erkundung/Soziales, roter Faden ↔ offene Welt, Tabus) → 5 Grundstimmungen passend zum Regelwerk
    (aus dem Buchanfang erkannt, mit Pitch und Kostprobe; zweite beimischbar mit Verhältnis; „Überrasch mich“) →
    3 Ideen → Kampagnenbibel (Geheimnis, Gegenspieler mit Zeitleiste, Fraktionen, Orte, NSCs, Einstieg, Finale) →
    Sitzungsplan in Paketen zu 4 (Gratis-Anbieter: 3), jede Anfrage kennt die bisherigen Cliffhanger; Szenen mit Art,
    Hinweise nach Drei-Hinweis-Regel, Begegnungen mit Werten aus Buchauszügen. Kostenschätzung vor dem Start.
    Übernahme ins Gedächtnis (ohne Dubletten), als aktuelle Kampagne, Begegnungen in den Kampf, Markdown-Export.
    Zustand in `state.oracle`; Auswahl wird über Namen verglichen (nach Neuladen neue Objekte).
    Noch offen: Ausarbeitung pro Sitzung (Vorlesetexte, Handouts, Klangszene), Anpassung nach jeder Sitzung aus dem
    Sitzungslog, PDF-Kampagnenbuch, Leiten durch die KI-Spielleitung.
17. **Impressum & Datenschutz** (`impressum.html`, verlinkt in Einstellungen und Spieleransicht; README-Abschnitt),
    Gliederung wie bei Umspannzeit. Dabei korrigiert: PeerJS nutzt Google-STUN und eigene TURN-Server
    (eu-0/us-0.turn.peerjs.com) – Inhalte gehen also nicht immer direkt, sondern notfalls verschlüsselt über PeerJS.
    geht nicht per API, nur in der Console. Daher: Nutzer trägt Kontostand ein, App zieht ab (Schätzung), Warnung unter
    einer Grenze, Knopf zur Abrechnungsseite. Preisliste muss bei Preisänderungen in `js/costs.js` angepasst werden.
18. **Orakel: Reiter „Ausarbeitung“** (Wunsch: nach dem Plan die ganze Kampagne mit allem vorbereiten). Pro Sitzung
    eine Anfrage (`genPrep`): Rückblick/Prolog, je Szene Vorlesetext (2. Person Plural, ohne Geheimnisse), SL-Infos,
    Proben (Fertigkeit, Schwierigkeit mit Quelle, Erfolg/Misserfolg), NSC-Dialoge, Klang (Musik-/Atmo-IDs, unbekannte
    werden verworfen), 0–2 Handouts (unbekannte Art → Brief), Schlusstext. Jede Sitzung kennt Ende und Schlusstext der
    vorigen. „Ganze Kampagne ausarbeiten“ nacheinander mit Fortschritt und „Anhalten“; einzeln neu ausarbeiten.
    Vorlesen per Sprachausgabe (de-DE), „Zeigen“ auf der Spieleransicht, Klangszene starten, Handout fertig ausgefüllt
    im Generator öffnen, Kampagnenbuch als Druckansicht (neues Fenster, Vorlesetexte hervorgehoben, Seitenumbruch pro
    Sitzung, „als PDF speichern“), Markdown mit Ausarbeitung. Neuer Sitzungsplan verwirft die alte Ausarbeitung.
    Behoben: Ein Orakel-Ergebnis malte sich über eine andere Ansicht, wenn man währenddessen wegnavigiert hatte.
19. **Handy-Anpassung** (Wunsch: manche Seiten passten nicht aufs Handy). Alle Ansichten in drei Designs bei 320, 390
    und 768 px geprüft (Messung: kein Element breiter als der Bildschirm). Ursachen: Grid-/Flex-Kinder ohne
    `min-width: 0`, breite Tabellen, lange Wörter, Knöpfe ohne Umbruch. Lösungen: Tabellen aus der KI-Antwort in
    eigenem Scrollbereich (`.md-tabelle`); Initiative-Tabelle im Kampf wird am Handy zu Karten (Name + Knöpfe, INI/LP,
    RS/Zustände); Glossar-Einträge und Orakel-Proben gestapelt mit Beschriftung; „Senden“ wird nicht mehr abgeschnitten;
    Silbentrennung für Überschriften. Service-Worker-Cache auf v15.
20. **Assistent am Handy als Vollbild-Chat**: Kein Überlauf mehr, aber der Assistent war am Handy trotzdem unbedienbar.
    Die Generatoren füllten den ersten Bildschirm, der Chat steckte als Scrollkasten in der scrollenden Seite, und die
    Eingabe lag unterhalb des Bildschirms. Jetzt (≤ 900 px): Die Generatoren sind eine wischbare Leiste oben, der
    Verlauf füllt den Rest, die Eingabe bleibt immer sichtbar (`100dvh`). Cache auf v16.
21. **Kampagnen-Seite** (Wunsch: „Wo ist meine Kampagne, wie starte ich wieder hinein?“ – die App kannte nur eine
    Kampagne, ein neues Orakel überschrieb das alte). Startseite „🏰 Kampagnen“: oben alle Kampagnen als wischbare Leiste,
    die aktive steht auch in der Navigation. Technik (`js/campaigns.js`): Die aktive Kampagne bleibt im Zustand, damit
    alle Ansichten unverändert laufen; die anderen liegen in IndexedDB unter `kampagne:<id>`. Beim Wechsel wird
    abgelegt und geladen (`BOUND`: Kampagne/Welt, Chat, Log, Zusammenfassungen, Charaktere, Kampf, KI-Spielleitung,
    Handouts, Klangszenen, Orakel). Global bleiben Bibliothek, Glossare, eigene Sounddateien, Einstellungen, Kosten.
    Bisherige Daten werden beim ersten Start zur ersten Kampagne. Reiter: Übersicht (Weiterspielen, Kampagnenbibel),
    Sitzungen (Plan + Ausarbeitung + Log + Zusammenfassung je Sitzung, Status geplant/läuft/gespielt, Log direkt in
    der Sitzung, „Sitzung beenden“ → Zusammenfassung + Vorschläge), Welt (bisheriges Gedächtnis, ✍️ eigen / ✨ KI),
    Spieler (Kopieren aus anderer Kampagne), Material, Notizen (gehen als SL-Wissen an die KI). Neue Kampagne: leer,
    mit dem Orakel oder aus einem Gamebook. Einzel-Export/-Import, Komplett-Sicherung enthält alle Kampagnen.
    **KI fragt immer:** Assistent und Generatoren hängen bei neuen NSCs/Orten/Fäden einen unsichtbaren Block
    `<kampagne>[…]</kampagne>` an; darunter erscheint „📥 In die Kampagne übernehmen?“ mit abwählbaren Einträgen.
    Das Log und „Sitzung beenden“ schlagen ebenfalls nur vor. Vorhandenes wird nur ergänzt, eigene Einträge nie
    überschrieben. Das Orakel fragt einmal nach der Bibel („Als neue Kampagne anlegen“ oder „In … übernehmen“, bei
    leerer Kampagne nur „anlegen“); danach landen Plan und Ausarbeitung automatisch dort.
22. **Recherche, Menü-Ordner, Komplett zurücksetzen.** Neue Ansicht „🔎 Recherche“: KI-Recherche über das
    serverseitige Werkzeug `web_search_20260318` (max. 5 Suchen, `pause_turn` wird fortgesetzt, Quellen aus
    Zitaten und Suchergebnissen, Suchkosten 0,01 $ im Kostenzähler, nur mit Claude), Direktsuche-Links und offizielle
    Regelquellen je System. Menü: Kampagnen oben, Ordner „Am Spieltisch“ (alles, was zur Kampagne gehört) und
    „Werkzeuge“ (Bibliothek, Recherche, Übersetzen, Glossar), Einstellungen unten; Ordner merken sich auf/zu, die aktive
    Ansicht klappt ihren Ordner auf. Auf der Kampagnen-Übersicht ein Schnellzugriff auf alle Spieltisch-Werkzeuge.
    Einstellungen: eigene Karte „🧨 Komplett zurücksetzen“ mit Bestätigungswort LÖSCHEN und Sicherung vorab; löscht die
    ganze IndexedDB (alle Kampagnen, Bücher, Sounds, Schlüssel), localStorage und den Offline-Speicher.
23. **Changelog und schlichte Symbole** (Wunsch: „erwachsener“). Menü und Schnellzugriff mit einfarbigen
    Linien-SVGs (`js/icons.js`, Strichfarbe = Textfarbe) statt bunter Emojis; Emojis auch aus Zahlen und Karten der
    Kampagnen-Seite entfernt. Changelog in `js/changelog.js` (Version 0.9) und `CHANGELOG.md`; im Menü unten
    „Version · Was ist neu“, in Einstellungen → Über; nach einem Update einmal ein kurzer Hinweis.
24. **Profi-Analyse umgesetzt, Teil 1: Vereinfachen und Sicherheit (Version 1.0).** Einsteiger-Ansicht (neue
    Nutzer: 7 Menüpunkte flach; wer schon Daten hat, bleibt bei „Alle Funktionen“; Umschalter unten im Menü).
    Sitzungslog-Seite entfällt (`#log` öffnet „Sitzungen“; dort je Sitzung Zusammenfassung und Welt-Vorschläge,
    Sitzung 1 auch ohne Plan). „Nachschlagen“ = Bibliothek + Recherche, „Übersetzen & Glossar“ als Reiter
    (`SUBTABS`/`PARENT` in app.js). Unter KI-Antworten ein Menü „Übernehmen ▾“. Lines & Veils je Kampagne
    (`campaign.safety`), gehen in `systemPrompt` und damit in jede KI-Anfrage. X-Card: Knopf „X“ auf der
    Spieleransicht schickt anonym `{t:"xcard"}` (PeerJS oder BroadcastChannel), die SL bekommt 12 s einen Hinweis.
    Offen aus der Analyse: Live-Modus mit „Ich hänge fest“, Lazy-DM-Vorbereitung mit Geheimnissen, Geräte-Übertragung,
    Spieler-Wiki, Uhren/Fronten, Spickzettel, Sparmodus.
25. **Live-Modus (1.1).** Ansicht `#live` (erster Punkt unter „Am Spieltisch“, auch für Einsteiger): aktuelle Sitzung
    mit Szenen zum Blättern (`campaign.liveScene`), Vorlesetexten, Proben, Dialogen, Klang, Rückblick und Schluss;
    rechts Schnell-Log, Würfel, Mini-Initiative, NSCs. „Ich hänge fest“ (effort low, 2000 Tokens) bekommt Szene, Lage,
    letzte Logeinträge und offene Fäden. „Weiterspielen“ und „Zur Sitzung“ auf der Übersicht führen hierher.
26. **Vorbereitung in 8 Schritten (1.2)** nach Mike Shea („Return of the Lazy Dungeon Master“), als schlanke Alternative
    oder Ergänzung zum Orakel: je Sitzung in „Sitzungen“ aufklappbar (`campaign.prep8[nr]`), KI füllt nur leere Felder.
    Live-Modus zeigt Einstieg, Szenen, Orte/NSCs/Gegner/Belohnungen und Geheimnisse zum Abhaken („Aufgedeckt: …“ ins Log);
    „Ich hänge fest“ bekommt die offenen Geheimnisse.
27. **Assistent im Live-Modus (1.3)** (Wunsch: am Tisch alles auf einer Seite, auch die vorbereiteten Texte).
    Fragefeld im Live-Modus (Bibliothek + Gedächtnis + aktuelle Szene, effort low, landet auch im Chatverlauf), Knöpfe
    Vorlesen/Zeigen/Als Vorlesetext ablegen/Ins Log. Neues Ziel unter Assistenten-Antworten „In den Live-Modus“:
    `campaign.liveTexts[nr]` für die laufende bzw. nächste Sitzung, Markdown wird zu Vorlesetext geglättet.
28. **Live-Modus radikal vereinfacht (1.4)** (Rückmeldung: „zu viel und kompliziert“). Drei Reiter statt Raster:
    Vorlesen (Rückblick, Szenen, bereitgelegte Texte, Schluss in Reihenfolge; SL-Infos dezent), Nachschlagen (ein Feld:
    lokale Regelsuche + Kampagnenwissen aus `campaignFacts()`, darunter „KI fragen“), Kampagne (alles Erarbeitete in
    Gruppen mit Filter, Geheimnisse zum Abhaken). Unten nur noch eine Zeile „Notiz fürs Log“. Würfel/Initiative entfernt.
29. **Vorbereiten und Spielen getrennt (1.5).** Kampagnen → Sitzungen als Werkbank: Vorlesetexte der Ausarbeitung
    direkt bearbeiten (`data-pe`), eigene Texte (`campaign.liveTexts[nr]`) bearbeiten, ordnen, erzeugen (`genReadText`),
    „Mit KI ausarbeiten“ ruft `genPrep` (aus oracle.js exportiert), Marke „spielbereit“, Knopf „Im Live-Modus öffnen“.
    Live-Modus: Auswahl Kampagne/Sitzung (`campaign.liveNr`), Start/Stop mit Uhr (`liveStart`), Stop zeigt eine
    Abschlusskarte mit Zusammenfassung und Welt-Vorschlägen (ohne KI: eigenes Textfeld), danach ist die nächste Sitzung
    gewählt. „Vorlesen“ beginnt mit „Was bisher geschah“ aus der letzten Zusammenfassung. Ab 1100 px zwei Spalten
    (Vorlesen links, Nachschlagen/Kampagne rechts). Kopfleiste zeigt am Handy den Seitentitel statt des Schriftzugs.
30. **Datengröße (1.6)** in Einstellungen → Daten (Aufstellung, Größe der Sicherungen, `navigator.storage.estimate`).
31. **Werkzeuge am Tisch (1.7).** Werkzeugleiste im Live-Modus (Würfel, Kampf, Klang, Zeigen, Spieler); jedes öffnet eine
    Schublade (`#lv-panel`, fest am rechten Rand, am Handy als Blatt von unten), immer nur eine, bleibt beim Neuzeichnen
    offen, schließt beim Verlassen. Echte Pop-up-Fenster bewusst verworfen: Pop-up-Blocker, auf Tablet/Handy nicht
    nutzbar, Fenster verschwinden hinter dem Hauptfenster; ein zweites Fenster lohnt nur für die Spieleransicht.
32. **Menü: Vorbereiten und Spielen (1.8).** Großer Knopf „Spielen“ (`playButton()`, zeigt nächste/laufende Sitzung),
    Ordner „Vorbereiten“ (standardmäßig offen), „Tisch-Extras“ (Kampf, Spieleransicht, KI-Spielleitung), „Werkzeuge“.
    Assistent heißt „Ideen & Fragen“. Symbolreihe auf der Kampagnen-Übersicht entfernt. Einsteiger: Spielen + 6 Punkte.
33. **Startseite und Kampagnenwahl (1.9).** `#willkommen` ist die neue Startseite (Logo führt dorthin): Begrüßung nach
    Tageszeit („Meisterin oder Meister der Geschichten“), Spruch des Tages, Karten Weiterspielen/Kampagnen/Orakel. „Spielen“ zeigt
    zuerst die Kampagnenwahl (`livePicked`), außer eine Sitzung läuft oder man kommt aus der Kampagne. Fehlende Symbole
    nach Updates: HTTP-Cache mischte alte `icons.js` mit neuer `app.js` – Service Worker holt jetzt mit
    `cache: "no-cache"` (Neuvalidierung), unbekannte Symbole fallen auf ein Ersatzsymbol zurück.
34. **Dokumente der Kampagne und Scan-Lesen (1.10, Paket 1 des Umbaus „Abenteuer in Kampagnen“).** Plan: Kampagne →
    Abenteuer → Sitzungen, Dokumente auf jeder Ebene (Paket 2–5 folgen: Abenteuer, neues Menü, Splitscreen mit
    Stöber-Reitern, Dokument analysieren). Hier: `campaign.docIds`/`docAll`, `scopeIds()`/`scopedSearch()` in library.js
    (kein Verknüpftes = ganze Bibliothek; leeres `docIds` filtert in `search()` alles weg, darum nie durchreichen).
    `kind` um Rollen erweitert (`KINDS`, `RULE_KINDS`). Eingescannte PDFs: Seiten unter 40 Zeichen; >30 % davon =
    Scan-Buch. Original in kv `scan:<id>` bis alles gelesen ist; `doc.scan = {total, pending, failed}`. `readScan()`
    rendert Seiten (lange Kante 1800 px, JPEG) und schickt 3 je Anfrage an `readPages()` (Haiku 5.5, effort low,
    Denken aus mit Rückfall bei 400). Probe mit 2 Seiten zuerst; Abschnitts-IDs `docId:Seite*1000+n` bleiben nach
    Nachlesen sortiert. Qualität der echten Erkennung nur mit Schlüssel prüfbar – die Probe ist die Qualitätsprüfung.
    Abgeschnittene Antworten (`max_tokens`) speichern die unvollständige letzte Seite nicht, sie bleibt offen. Fortschritt
    wird mit `saveNow()` sofort gesichert (mit dem entprellten `save()` gingen Stand und Scan-Original beim schnellen
    Neuladen auseinander). Probe zeigt die gemessenen Kosten und rechnet den Rest hoch.
    Bekannt: veraltete Tests `home.test.js` (Namensabfrage) und `orakel.js` (🔮-Präfix).
35. **Abenteuer in Kampagnen (1.11, Paket 2).** `campaign.adventures[] = {id, titel, start, oracle, aufbauend, rueckblick,
    docIds, status}` und `campaign.advActive`; jede Kampagne hat immer mindestens eins. Das Orakel liegt im Abenteuer;
    `state.oracle` gibt es nicht mehr (nur Zugriffsfunktionen `Camp.oracle()/setOracle()/oracleOfNr()/allOracles()`).
    Migration `Camp.migrate(rec)`: idempotent, läuft beim Start (aktive Kampagne), in `load()` (Wechsel, Import,
    inaktive Kampagnen) und liest im alten Format; `metaOf()` versteht beide Formate. Sitzungsnummern bleiben über die
    Kampagne eindeutig (`Camp.nextNr()`), die Zugehörigkeit ist ausdrücklich (Plan des Abenteuers oder
    `extraSessions[].adv`), sonst nach `start`. Ein Plan reserviert Nummern: bei Neuplanung dieselben wieder, neue ab
    `nextNr()` (keine Kollision mit anderen Abenteuern, Logs bleiben dran). Prompts rechnen lokal („Sitzung 2 von 6“).
    „Baut auf“: `Camp.priorContext()` (Rückblicke früherer Abenteuer) in Orakel- und Assistenten-Prompts; eigenständige
    Abenteuer sehen nur eigene Zusammenfassungen und Logs. Suchbereich der KI = Kampagnenbücher + Bücher des aktuellen
    Abenteuers (`Camp.currentAdv()`). Welt-Einträge tragen `adv` (Herkunft, Filter). Reiter „Abenteuer“, Sitzungen nach
    Abenteuern gruppiert, Live-Auswahl mit `<optgroup>`. Tests: `kamp2.js` (Altformat aktiv + inaktiv, Export/Sicherung
    auch mit alten Dateien), `abenteuer.test.js` (41 Prüfungen). Noch offen: Menü (Paket 3), Splitscreen mit
    Stöber-Reitern (4), Dokument analysieren (5).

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
3. ~~v0.3: Spieleransicht auf zweitem Gerät, Karten mit Nebel des Krieges~~ (erledigt).
4. v0.4: Sprachein- und -ausgabe am Tisch, KI-SL mit Szenengedächtnis und Spoiler-Schutz.
5. ~~v0.5: Klangkulisse~~ (erledigt, inkl. Szenen, eigener Dateien und KI-Steuerung).
6. 🔮 Orakel: ~~erste Version, Ausarbeitung, Kampagnenbuch~~ (erledigt); weiter: Anpassung nach jeder Sitzung aus dem Sitzungslog, KI-Spielleitung leitet die Orakel-Kampagne.
7. Später: optionaler Proxy-Server, Sync zwischen Geräten, Anbindung eines Bildgenerators.

## Konzept: Klangkulisse (v0.5, umgesetzt)

Wunsch: musikalische Untermalung am Tisch, Effekte und Hintergrundmusik per Knopf wählbar.

**Bedienung**
- Neue Ansicht 🎵 „Klangkulisse“ und eine kleine, immer sichtbare Abspielleiste (Play/Pause, Lautstärke, aktuelle Stimmung).
- Drei Spuren, getrennt regelbar:
  - **Musik**: Playlist pro Stimmung (Erkundung, Taverne, Kampf, Spannung, Trauer, Triumph), sanftes Überblenden beim Wechsel.
  - **Atmosphäre**: Endlosschleifen, kombinierbar (Regen + Wind + Lagerfeuer).
  - **Effekte**: Soundboard mit großen Knöpfen für Einzelgeräusche (Tür, Schwerthieb, Donner, Schrei, Glocke, Alarm). Laufende Musik wird dabei kurz leiser (Ducking).
- **Szenen-Voreinstellungen**: ein Knopf setzt Musik und Atmosphäre zusammen (z. B. „Gewitternacht im Wald“), speicherbar.
- Startbelegung passend zum Design: Fantasy (Taverne, Wald, Kampf), Lovecraft (Dröhnen, Herzschlag, Flüstern), Sci-Fi (Raumschiff-Brummen, Alarm, Funk).
- Tastenkürzel für die Effekte (1–9), damit man am Tisch nicht suchen muss.

**Woher kommen die Klänge?** (Claude selbst erzeugt keine Audiodateien)
1. **Im Browser erzeugt** (Web Audio API): Regen, Wind, Feuerknistern, Brandung, Dröhnen, Herzschlag, Alarm, Funkrauschen.
   Kostenlos, offline, ohne Lizenzfragen, beliebig lang. Grundausstattung.
2. **Eigene Dateien**: MP3/OGG/WAV laden (lokal in IndexedDB wie die Bücher) und Knöpfen oder Stimmungen zuordnen.
   So nutzt man eigene oder gekaufte Musik (z. B. Tabletop-Audio-Pakete).
3. Optional ein kleines Paket **CC0-Geräusche** mitliefern (gemeinfrei; auf die Dateigröße achten, die App ist offline-fähig).
   Streamingdienste (Spotify, YouTube) gehen in einer statischen App nicht sauber (Anmeldung, Lizenzen), daher nicht geplant.

**KI-Anbindung**
- Die KI-Spielleitung kann die Stimmung mitliefern (z. B. `{"stimmung": "kampf"}`), und die Klangkulisse wechselt automatisch. Abschaltbar.
- Im SL-Assistenten schlägt ein Knopf zur aktuellen Szene eine passende Szenen-Voreinstellung vor.

**Technik**
- Web Audio API mit eigenem Lautstärkeregler (GainNode) pro Spur. Browser erlauben Ton erst nach einem Tipp, daher startet nichts automatisch beim Öffnen.
- Am Handy: Ton läuft weiter, solange die App offen ist. Ausgabe über Bluetooth-Box ist der typische Aufbau am Tisch.
- Später, zusammen mit der Spieleransicht (v0.3): Ton auf einem zweiten Gerät abspielen, gesteuert vom SL-Gerät.

## 36. „Ideen & Fragen“ wird „KI fragen“ (v1.12)
Der Bildschirm war verwirrend: Generatoren und Chat getrennt, zwei unklare Schalter, viele versteckte Aktionen. Jetzt ein Gespräch mit Kontextzeile („Die KI kennt …“), Schnell-Knöpfe über der Eingabe, beschriftete Schalter und zwei sichtbare Hauptaktionen pro Antwort. Das ist der Vorläufer des geplanten „KI fragen“-Fensters, das überall im Menü erreichbar sein soll (Paket 3).

Nachtrag: Auf Wunsch getrennt in zwei Reiter – „Fragen & Suchen“ (aufeinander aufbauendes Gespräch) und „Generieren“ (einzelne Aufträge mit optionalem Wunsch, eigene Ergebnisliste). Nachrichten tragen eine Marke `mode`; ältere Einträge werden daraus abgeleitet.

Nachtrag 2: Im Reiter „Fragen & Suchen“ sucht die App zuerst in der Bibliothek (kostenlos, Fundstellen sofort sichtbar) und gibt genau diese Stellen an die KI. Wählbar: erst Bibliothek dann KI (Standard), nur Bibliothek mit Knopf „Jetzt die KI dazu fragen“, oder nur KI. Ohne Treffer sagt die App das und die KI soll keine Regeln erfinden. Die Wahl wird in den Einstellungen der App gemerkt.

## 37. Sitzungen im Abenteuer (v1.13)
Der Reiter „Sitzungen“ ist weg; die Sitzungen stehen in der Karte ihres Abenteuers. Angezeigt wird je Abenteuer eigen gezählt („Rabenfluch · Sitzung 1“, in der Karte kurz „Sitzung 1“), intern bleibt die durchgehende Nummer (`Camp.sessionLabel`). Mit nur einem Abenteuer ändert sich nichts. Die KI-Prompts nennen die lange Form, damit „Sitzung 1 vom Rabenfluch“ zum Kontext passt. Mitgenommen: vorbereitete Sitzungen (prep8, Vorlesetexte) erscheinen auch ohne Plan/Log in der Liste.
Offen: „nur in diesem Abenteuer“ für Welt-Einträge. Bekannt: ein toter Handler `[data-ende]` und die Tests `liveass.test.js`/`lazy.test.js` (Live-Teil) sind veraltet.

## 38. KI fragen startet leer, Menü schließt außen (v1.14)
Nachrichten tragen einen Zeitstempel `ts`; „KI fragen“ zeigt und nutzt nur Nachrichten seit dem Öffnen der Seite (ältere bleiben gespeichert, z. B. für den Live-Modus). Beispieltexte und Platzhalter im Ergebnisfenster entfallen. Das Handy-Menü schließt per Klick daneben oder Esc; geprüft wird der Ereignispfad (`composedPath`), weil das Menü sich beim Klick neu zeichnen kann.

## 39. „Nur in diesem Abenteuer“ für Welt-Einträge (v1.15)
Eintrag-Feld `nur` (zusammen mit `adv`). `Camp.visibleEntities()` liefert gemeinsame Einträge plus die des aktuellen Abenteuers; genutzt von Gedächtnis-Kontext der KI und Live-Suche. In der Welt-Liste bleibt alles sichtbar (Marke „nur: Abenteuer“). Wird ein Abenteuer gelöscht, werden seine Einträge wieder gemeinsam. Standard bleibt: gemeinsame Welt. KI-Vorschläge setzen den Haken nicht von selbst.

## 40. Neues Menü (v1.16)
Fünf Punkte statt drei Ordner. Seitenzuordnung (`PARENT`/`SUBTABS` in app.js): Kampagnen = Kampagne, Orakel, Charaktere, Handouts, Karten, Klangkulisse · Spielen = Live-Modus, KI-Spielleitung, Würfel & Kampf, Spieleransicht (Reiter-Streifen verschwindet, sobald eine Sitzung läuft) · Bibliothek = Bücher, Recherche, Übersetzen, Glossar. Einsteiger-Schalter bleibt und blendet die fortgeschrittenen Reiter aus (`FORTGESCHRITTEN`). „KI fragen“ als Fenster (`#ki-schublade`) rendert `viewAssistent` in einen Container; auf `#assistent` und `#live` ist der Knopf weg. Design-Auswahl nun in den Einstellungen (Ereignis-Delegation). Offen aus der Planung: Splitscreen im Live-Modus (Paket 4), Abenteuer aus Buch (Paket 5).

## 41. Geteilter Bildschirm im Live-Modus (v1.17)
Breite ab 900 px (`wideLive`). Rechts drei Reiter: Suchen (wie bisher, Fundstellen öffnen den Leser), Stöbern (`liveKampagne`: Kategorien-Chips `STOEBER_KAT`, Bereich = Kampagne oder Abenteuer über die `adv`-Marke der Fakten; `campaignFacts({alle})` zeigt der Spielleitung auch „nur hier“-Einträge anderer Abenteuer, die KI-Sicht bleibt gefiltert), Dokumente (`liveDokumente`: Seiten aus `docText`, im Speicher zwischengelegt). Nebenbei: Sitzungsnummern aus `Object.entries` waren Strings und bekamen falsche lokale Namen (jetzt `Number`).

## 42. Abenteuer aus einem Buch (v1.18)
Dritter Weg im Dialog „Neues Abenteuer“. `bookParts` teilt das Buch an Seitengrenzen (~24.000 Zeichen), `bookEstimate` schätzt Kosten vorab, `fillFromBook` (oracle.js) liest jeden Abschnitt mit `READ_MODEL` (Haiku, ohne Nachdenken, mit Wiederholung ohne die Parameter bei 400), führt die Auszüge zur Bibel zusammen und plant die Sitzungen mit `genSessions` (die bekommt den Buchverlauf als Vorlage). `ask`/`askJSON` haben dafür `model` und `signal`. Ein leeres einziges Abenteuer wird genutzt, sonst ein neues angelegt; bei Abbruch oder Fehler wird zurückgesetzt. Nicht gegen die echte API geprüft: Parameter von Haiku 5.5 (thinking disabled).

## 43. Texterkennung auf dem Gerät (v1.19)
Tesseract.js 5.1.1 liegt vollständig in `vendor/tesseract/` (Programm, Worker, Rechenkern mit und ohne SIMD, Sprachdaten deu/eng aus tessdata_fast; Apache-2.0, Lizenzen daneben) – keine Abrufe aus dem Netz, im Test mit gesperrtem Netz bestätigt. Rund 14 MB, wird erst beim Lesen geladen und nicht vorab zwischengespeichert. `readScan(id, {engine: "lokal", lang})` rendert jede Seite mit ~2400 px und erkennt sie nacheinander; Fortschritt wird je Seite gesichert, Abbruch nach der laufenden Seite. Der Scan-Dialog bietet beide Wege; ohne Schlüssel ist „Auf diesem Gerät“ vorgewählt. Grenzen: mehrspaltige Seiten, Tabellen und Handschrift werden schlechter erkannt als mit der KI.

## 44. Neues Abenteuer überall, KI-Modus beim Spielen (v1.20)
„＋ Neues Abenteuer“ liegt als Aktion in der Reiter-Leiste von Kampagnen (`#neu-abenteuer`); nach dem Anlegen führt `zuAbenteuern` in Kampagnen → Abenteuer. Die Live-Auswahl zeigt „Die KI leitet“ (Link zu `#spielleitung`) als zweiten Modus; ein Schalter innerhalb des laufenden Live-Modus ist bewusst nicht gebaut. Aufgeräumt: toter Handler `[data-ende]`; die alten Tests liveass und lazy sind an das neue Layout angepasst, home und kamp (altes Namensfeld, alte Kampagnen-Chips) liegen unter `veraltet/` im Arbeitsordner.

## 45. Neues Abenteuer als Unterreiter, Lupe (v1.21)
Der Dialog „Neues Abenteuer“ wurde zum Formular (`adventureForm`) im Unterreiter „＋ Neues Abenteuer“ des Reiters Abenteuer (`abSub`); der Knopf in der Kampagnen-Leiste springt dorthin (`zuAbenteuern(main, "neu")`). Der Kopfzeilen-Knopf für das KI-Fenster trägt eine Lupe (eingebettetes SVG in index.html) und den Text „Fragen & Suchen"; am Handy nur das Symbol.

## 46. Charakter-Werkstatt, Teil 1 (v1.22)
Drei Stufen je nach Lizenz: (1) offene Systeme mit eingebauten Listen – D&D 5e SRD 5.1 (CC-BY-4.0, Hinweis im Assistenten, auf dem Bogen und in NOTICE.md); (2) bekannte Systeme nur als Gerüst – Cthulhu 7, DSA 5: keine Listen, keine Buchtexte; (3) beliebige Regelwerke über eine einmalige Kurzanalyse des eigenen Buches (Katalog je Buch, Kostenschätzung vorab) – folgt als zweiter Teil. `js/systeme.js` hält Profile (`SYSTEME`), feste Rechnungen und Prüfungen; die KI rechnet nie. Charaktere tragen `system` und `vorlage` (Bogenvorlage); `data` bleibt flach, damit Spieler-Tab, Live und KI-Spielleitung weiter lesen. Bilder: bewusst nicht (Entscheidung der Spielleitung). Offen: Stufenaufstieg, Zauberlisten, Ausrüstungslisten.

## 47. Regelwerk-Analyse für die Charakter-Werkstatt (v1.23)
Teil 2: `js/regelanalyse.js`. Acht gezielte Suchen im eigenen Buch (Schritte, Herkunft, Klassen/Berufe, Hintergründe, Werte und Methoden, Fertigkeiten, abgeleitete Werte, Ausrüstung) plus optional der Charakterbogen werden mit dem günstigen Lesemodell ausgewertet (9 Anfragen). Ergebnis in `state.kataloge[docId]` (Gerät, nicht Repo; Teil von Sicherung und Export). `katalogProfil` macht daraus ein Werkstatt-Profil: Auswahllisten mit Seitenzahl, Werte (Würfelausdruck aus dem Buch oder von Hand), abgeleitete Werte als Formel-Hinweise mit optionalem KI-Vorschlag – es wird nicht gerechnet. Info-Knopf „i" (`wk-info`) je nach Stufe: offen, Gerüst, analysiert. Grenze: Retrieval statt ganzes Buch; Listen können unvollständig sein („Anderes“ erlaubt eigene Einträge).

## 48. Pathfinder 2e fest eingebaut (v1.24)
`SYSTEME.pf2` in js/systeme.js (ORC): sechs Abstammungen (Zwerg, Elf, Gnom, Goblin, Halbling, Mensch plus „Andere“ mit Handwerten), zwölf Klassen (TP, Schlüsselattribut, geübte Fertigkeiten, Wahrnehmung, Rettungswürfe, Zauberattribut). Attribute = Zahl der Steigerungen (Stufe 1, ohne Schwächen). Bewusst nicht eingebaut: Leshy und Orc (Werte nicht sicher), Hintergründe, Talente, Zauber, Klassenmerkmale, Stufenaufstieg. Werte stammen aus dem Gedächtnis des Autors; eine Prüfung gegen Player Core steht aus.

## 49. Bedienungs-Überarbeitung, Teil 1: Struktur (v1.25)
Ergebnis einer Prüfung aus Sicht einer Spielleitung (drei Leisten übereinander, doppelte Begriffe, fünf Suchorte, Live ohne Plan-Szenen, drei Vorbereitungswege, Einstellungen mit Fachwörtern). Teil 1: eine Leiste für die Kampagne; `kampRoute` öffnet die alten Adressen im Rahmen der Kampagne (`#orakel` → Abenteuer, `#charaktere` → Charaktere, `#handouts/#karten/#klang` → Material mit Unterbereich `matSub`); der Reiter „orakel“ ist unsichtbar und hebt „Abenteuer“ hervor. Teil 2: Spielen (Szenen im Live-Modus, Handy, Suchen). Teil 3: Vorbereitung und Einstellungen.

## 50. Bedienungs-Überarbeitung, Teil 2: Spielen (v1.26)
Plan-Szenen im Live-Modus (`liveVorlesen`, `c.szenenOk[nr]`), Handy-Beschriftungen, kürzere Reiter, Werkzeug „Spieler“ → „Charaktere" (es zeigt `state.characters`, nicht die Spieleransicht – die Einschätzung in der Prüfung war dort falsch), Suchorte benannt und verbunden.

## 51. Bedienungs-Überarbeitung, Teil 3: Vorbereiten und Einstellungen (v1.27)
`.vorbereiten` bündelt in jeder Sitzungskarte die zwei Wege (data-ausarbeiten und `.k-prep8` bleiben erhalten). Standardmodell als Konstante `STANDARD_MODELL` (store.js) – für neue Nutzer Sonnet 5.5; bestehende Einstellungen tragen ihr Modell bereits, daher keine stille Umstellung. Alle drei Stellen mit Modellrückfall (ai.js) und die Kostenschätzungen (oracle.js) nutzen die Konstante.

## 52. Regelwerk als erster Schritt der Kampagne (v1.28)
Kampagnen tragen `system` (eingebaute Id, `doc:<id>`, `k:<id>` für analysierte Bücher oder `frei`) und `systemName`. `Camp.rulebookId()` liefert das Buch (gewähltes, sonst verknüpftes, sonst erstes der Bibliothek) und stellt im Orakel das Regelwerk vor. Auswahl in Neue Kampagne und Bearbeiten (`systemFelder`/`systemSpeichern`); die KI bekommt „Regelsystem: …“; die Charakter-Werkstatt startet mit dem Regelwerk der Kampagne. Anlass: Rückmeldung, dass man nirgends wählen konnte, worauf die Kampagne basiert.

## 53. Freie Quellen holen (v1.29)
Auf Wunsch: freie Regelwerke/Gamebooks auswählbar, auch aus der Recherche. `js/freie.js`: `HOLEN` (Open5e-API, erlaubt Browser-Zugriff, Lizenzen OGL/CC-BY/ORC → `holeOpen5e` baut Markdown und ruft `importFile`), `LINKS` (Project Aon: Lizenz nur persönlicher Gebrauch, keine Weitergabe; AoN, Wizards, itch.io u. a. erlauben kein Laden aus dem Browser → nur Link), `ladeAdresse(url, art)` (fetch, Dateiendung aus Inhaltstyp; bei CORS-Sperre klare Anleitung). UI: `freieQuellenKarte/-Binden` in Bibliothek und Recherche, Knopf „In die Bibliothek“ je Recherche-Quelle. Bewusst nicht gebaut: Suche in archive.org (meist unlizenzierte Scans).

## 54. Abenteuer kennen ihr Regelwerk (v1.30)
`doc.system` (eingebaute Id oder `doc:<id>`, leer = unbekannt). `systemAusText` (systeme.js) zählt Treffer der `erkennen`-Muster in Name und Anfang des Buchs; sicher nur bei ≥2 Treffern und doppeltem Abstand zum Zweiten. Bibliotheksliste: Auswahl „gehört zu“ für alle Rollen außer Regelwerk/Hausregeln. Neue Kampagne aus Gamebook belegt `#d-sys` vor, wenn leer.

## 55. Freie Quellen sortiert (v1.31)
Karte nach Gruppen (`gruppe`: regel/mehr, `ABENTEUER`), Systemfilter mit denselben Schlüsseln wie `SYSTEMS` der Recherche (Regel-Links kommen von dort, keine doppelte Liste). Hinweis: PR #54 war in den Zweig von #53 gemergt worden, nachdem #53 schon in main war – die Regelwerk-Erkennung (v1.30) kam deshalb erst mit diesem PR nach main.

## 56. Welt mit einem Klick (v1.32)
Modulvariable `weltFilter {typ, adv}`; Chips statt Typ-Auswahl, Zähler aus der gefilterten Basis (Abenteuer + Suche). Abenteuer-Karten setzen den Filter (`data-welt`) und wechseln in den Reiter Welt; der Reiter selbst setzt ihn zurück.
