# Meisterschirm – Marktanalyse, Bedarfsanalyse und simulierte Kampagne

Stand: Dezember 2026

Ziel: eine Web-App (GitHub Pages), die Spielleitenden bei Pen & Paper die Arbeit stark abnimmt
und später selbst leiten kann. Gefüttert wird sie mit Regelwerken und Gamebooks. Sie übersetzt,
erzeugt Karten in mehreren Stilen und Charakterbögen. Die KI-Funktionen laufen über die Claude-API.

---

## 1. Vergleichbare Produkte

| Kategorie | Produkte | Was sie gut machen | Was fehlt (für uns) |
|---|---|---|---|
| **KI-Spielleitung (voll)** | Friends & Fables, AI Realm, LoreKeeper, EverweaveAI, AI Game Master (App) | Spielen ohne menschliche SL, Charakterbögen, Inventar, XP, Gedächtnis über Notizen/Zusammenfassungen | Meist fest auf D&D 5e. Eigene Regelwerke oder deutschsprachige Systeme (DSA, Splittermond) fehlen. Abo-Pflicht, Daten liegen beim Anbieter |
| **KI-Co-SL** | LorePanic, Quest Portal AI Assistant, Jenova „Roleplay Game Master“ | PDFs hochladen und Regeln nachschlagen, NSCs/Lore/Statblöcke generieren, Sitzungsmitschnitt mit Recap | Geschlossen und kostenpflichtig, teils stark Marketing-getrieben, Fokus auf Englisch |
| **Open Source / lokal** | ink & bone (14 Systeme, Regelbuch-Upload, lokal), DM20 Protocol (MCP-Server, PDF-Bibliothek), NarrativeEngine-P, Personal Dungeon Master, Adventure Engine of Corvran (Zustand in Markdown-Dateien) | Regelbuch-Suche aus Originaltext statt Halluzination, Zustand in Dateien, Spoiler-Schutz, gesetzte Würfel | Installation nötig (Server, Go, Python). Nichts davon ist „einfach im Browser öffnen“ |
| **Karten** | Azgaar (Welt, Open Source), Watabou (Städte/Dungeons), Inkarnate (handgezeichnet, Freemium), Wonderdraft (Region, Desktop), Dungeondraft (Battlemaps) | Je ein Maßstab sehr gut | Kein Werkzeug deckt alle Maßstäbe ab, keins versteht eine Textbeschreibung („Küstenregion mit Sumpf im Süden“) |
| **Weltenbau / Kampagnen-Wiki** | World Anvil, Kanka (kostenlos), LegendKeeper, Obsidian | Verknüpfte Einträge (NSC ↔ Ort ↔ Fraktion), Teilen mit Spielern | Keine KI am Spieltisch, kein Würfel/Kampf, Pflege kostet Zeit |
| **VTT** | Foundry, Roll20, Owlbear Rodeo, Fantasy Grounds | Karten, Token, Würfel, Licht | Schwere Einarbeitung (Foundry), Abos (Roll20), keine Automatisierung (Owlbear) |
| **Deutsche Charakter-Tools** | Helden-Software (DSA 4.1), Optolith (DSA 5), DSA Ultimate (iPad, verdeckte Proben) | Regelgenaue Bögen für *ein* System | Nur ein System, keine SL-Hilfe |

**Lücke:** Kein Werkzeug verbindet *beliebiges eigenes Regelwerk* + *deutschsprachig* + *KI-Assistenz am Tisch* +
*Karten* + *Charakterbögen* + *Kampagnengedächtnis* in einer App, die ohne Installation im Browser läuft und
die Daten beim Nutzer lässt. Genau dort setzt Meisterschirm an.

Quellen (Auswahl): PC Gamer („Generative AI is dividing RPG fans“), Tom's Guide (LoreKeeper), fables.gg-Vergleich
(Herstellerseite, also mit Vorsicht), Quest-Portal-Blog (PDF-Support), pkg.go.dev/github.com/digitalghost404/inkandbone,
Kanka- und LegendKeeper-Vergleichsseiten, arcaneeye.com und startplaying.games (Kartenwerkzeuge),
EN-World-Threads zu Vorbereitungsaufwand und SL-Umfragen, Sly Flourish DM-Umfragen.
Viele Seiten sind Hersteller- oder Affiliate-Texte – die Feature-Listen sind nicht unabhängig geprüft.

---

## 2. Was Spielleitende brauchen

Aus Umfragen (Sly Flourish), EN-World-Diskussionen und den Produktvergleichen ergeben sich wiederkehrende Probleme:

1. **Vorbereitungszeit.** Selbst „leichte“ Vorbereitung kostet oft 4 Stunden pro Sitzung. Viel davon fließt in Details, die nie vorkommen.
2. **Improvisation am Tisch.** Spieler gehen woanders hin als geplant: Man braucht sofort einen Namen, ein Gasthaus, einen Händler mit Persönlichkeit.
3. **Regeln nachschlagen.** Mitten in der Szene im 400-Seiten-PDF suchen bremst das Spiel. Die KI darf Regeln dabei nicht erfinden, sie muss aus dem Text zitieren.
4. **Kontinuität / Gedächtnis.** Wer war der Wirt in Sitzung 3? Was wurde dem Baron versprochen? Offene Fäden gehen verloren.
5. **Kampfverwaltung.** Initiative, Lebenspunkte, Zustände, Runden – viel Buchhaltung.
6. **Sprachbarriere.** Viele Abenteuer und Regelwerke gibt es nur auf Englisch, die Gruppe spielt auf Deutsch.
7. **Visuelles.** Karten und Handouts helfen enorm, kosten aber Stunden in Inkarnate & Co.
8. **Charaktererstellung.** Neue Spieler brauchen Hilfe, Bögen müssen zum System passen.
9. **Burnout / keine SL verfügbar.** Viele Gruppen haben niemanden, der leiten will. Daher der Wunsch nach einer KI-SL.

Was **Spielende** brauchen: einen verständlichen Charakterbogen, eine Zusammenfassung der letzten Sitzung,
eine Karte, schnelle Antworten auf Regelfragen und eine faire, transparente Würfelmechanik.

---

## 3. Simulierte Kampagne

Um die Anforderungen konkret zu machen, habe ich eine kurze Kampagne im Kopf „durchgespielt“: eine
generische Fantasy-Runde mit vier Spielern. Das Regelwerk ist ein einfaches W20-System
(Attribut + Fertigkeit gegen Schwierigkeit). Notiert ist bei jeder Szene, **wo die SL ins Stocken
gerät** und welches Werkzeug geholfen hätte.

### Sitzung 0 – Session Zero und Charaktere
- Die Gruppe: Mara (Waldläuferin), Jorin (Zwergenschmied), Ilsa (Heilerin), Tobi (Neuling, weiß nicht was er spielen will).
- **Stocken:** Tobi braucht 40 Minuten für den Bogen. Die SL blättert in den Regeln nach Startausrüstung.
- **Werkzeug:** Charaktergenerator, der den Bogen *aus dem hochgeladenen Regelwerk* ableitet und aus einem Konzept („listiger Halbling, Ex-Taschendieb“) einen fertigen Bogen macht. Druckansicht.
- **Stocken:** Die Gruppe fragt „Wo liegt eigentlich das Dorf?“
- **Werkzeug:** Weltkarte in 2 Minuten, beschriftet nach Beschreibung.

### Sitzung 1 – Das Dorf Kesselbruck
- Einstieg mit vorbereitetem Abenteuer (englisches Gamebook).
- **Stocken:** Die SL übersetzt den Vorlesetext spontan, holpert, verliert Atmosphäre.
- **Werkzeug:** Übersetzung ganzer Kapitel vorab, mit Glossar für feste Begriffe (z. B. „Hit Points → Lebenspunkte“). Der Ton des Originals bleibt erhalten.
- **Stocken:** Spieler betreten statt der Taverne die Schmiede (nicht vorbereitet). Es gibt weder Name noch Persönlichkeit, noch weiß die SL, was die Schmiedin über das Problem weiß.
- **Werkzeug:** NSC-Generator „auf Knopfdruck“, der die Kampagnenlage kennt. Der NSC wird automatisch ins Kampagnengedächtnis übernommen.
- **Stocken:** Mara will Spuren lesen. Welche Schwierigkeit? Regel unbekannt.
- **Werkzeug:** Regel-Suche mit Zitat und Seitenangabe aus dem Regelwerk.

### Sitzung 2 – Der Hohlweg (Kampf)
- Hinterhalt durch 5 Banditen + Anführer.
- **Stocken:** Initiative von 10 Teilnehmern auf Papier, Lebenspunkte radiert, Zustand „blutend“ vergessen.
- **Werkzeug:** Initiative-Tracker mit LP, Zuständen, Rundenzähler, Gegner-Statblöcke per KI aus dem Regelwerk.
- **Stocken:** Taktische Lage unklar („Wie weit ist der Bogenschütze weg?“).
- **Werkzeug:** Battlemap (Raster) im Kartengenerator.
- **Stocken:** Am Ende weiß niemand mehr genau, wer welchen Gegenstand genommen hat.
- **Werkzeug:** Sitzungslog mit schnellen Einträgen und KI-Zusammenfassung → „Was bisher geschah“.

### Sitzung 3 – Intrige in der Stadt
- Spieler verhandeln mit dem Baron, verfolgen einen Dieb, besuchen drei unvorbereitete Orte.
- **Stocken:** Die SL erinnert sich nicht, was Baron von Tannfeld in Sitzung 1 gesagt hatte.
- **Werkzeug:** Kampagnengedächtnis (NSCs, Orte, Fraktionen, offene Fäden). Der Assistent bekommt es automatisch als Kontext.
- **Stocken:** Verfolgungsjagd – es gibt keine Regel dafür im Buch.
- **Werkzeug:** KI schlägt eine Hausregel vor und *kennzeichnet sie klar als nicht aus dem Regelwerk*.
- **Stocken:** Stadtkarte fehlt.
- **Werkzeug:** Stadt-/Regionskarte im Stil „Pergament“.

### Sitzung 4 – Die SL ist krank (KI-Spielleitung)
- Die Gruppe will trotzdem spielen. Eine Spielerin bedient die App, die KI leitet.
- **Erkenntnisse:**
  - Die KI muss Würfe **anfordern**, statt sie selbst auszudenken. Die Spieler würfeln (oder die App würfelt sichtbar).
  - Sie braucht Regeln, Kampagnenzustand und die bisherigen Ereignisse als Kontext.
  - Sie darf Geheimnisse aus dem Abenteuer nicht vorzeitig verraten (Spoiler-Schutz: nur die SL-Ansicht sieht alles).
  - Ereignisse müssen ins Sitzungslog zurückfließen, damit die menschliche SL nächste Woche weitermachen kann.

### Ergebnis der Simulation: priorisierte Anforderungen

| Prio | Funktion | Begründung aus der Simulation |
|---|---|---|
| **P1** | Bibliothek: Regelwerke/Gamebooks (PDF, TXT, MD) laden, durchsuchbar, lokal gespeichert | Grundlage für alles, verhindert erfundene Regeln |
| **P1** | SL-Assistent (Chat) mit Regel-Zitaten + Kampagnengedächtnis | Sitzungen 1–3 |
| **P1** | Würfel + Initiative/Kampf-Tracker | Sitzung 2 |
| **P1** | Sitzungslog + KI-Zusammenfassung | Sitzungen 2–4 |
| **P1** | Schnell-Generatoren (NSC, Ort, Taverne, Beute, Gegner, Namen) | Sitzungen 1 und 3 |
| **P2** | Übersetzung (Text & ganze Bücher, mit Glossar) | Sitzung 1 |
| **P2** | Karten: Welt/Region/Insel, Stadt, Dungeon, Battlemap; Stile Pergament, Atlas, Nacht/Sci-Fi; KI-Beschriftung aus Beschreibung | Sitzungen 0, 2, 3 |
| **P2** | Charakterbögen: Vorlage aus Regelwerk ableiten, aus Konzept generieren, druckbar | Sitzung 0 |
| **P3** | KI-Spielleitung (Beta) mit Wurf-Anforderungen und Log-Rückfluss | Sitzung 4 |
| **P3** | Spieleransicht / Teilen, Handouts, Mehrgeräte-Sync | später |
| **P3** | Klangkulisse: Musik, Atmosphäre, Soundeffekte per Knopf | Wunsch nach Stimmung am Tisch (ergänzt Dezember 2026) |

---

## 4. Technische Entscheidungen

- **Reine statische Web-App** (HTML/JS, keine Installation, GitHub Pages). Alle Daten bleiben im Browser (IndexedDB). Export/Import als JSON-Datei für Backup und Gerätewechsel.
- **KI über die Claude-API** mit eigenem API-Schlüssel des Nutzers, der nur lokal im Browser gespeichert wird. Eine statische Seite kann keinen geheimen Schlüssel serverseitig verbergen. Deshalb nutzt jeder Nutzer seinen eigenen Schlüssel. Für eine öffentliche Version mit fremden Nutzern bräuchte es später einen kleinen Proxy-Server.
- **Regelsuche lokal (BM25)**: Bücher werden in Abschnitte zerlegt. Bei jeder Frage werden die passendsten Abschnitte (mit Seitenzahl) an Claude geschickt. So passen auch 1000-Seiten-Werke, und die Kosten bleiben niedrig.
- **Karten prozedural im Browser** (Rauschen → Höhen → Biome, Flüsse, Städte), gerendert in mehreren Stilen. Claude liefert Namen, Legende und Beschreibungen passend zur Textbeschreibung. Vorteil: sofort, kostenlos, beliebig oft neu würfelbar, als PNG exportierbar. Fotorealistische KI-Bilder sind mit der Claude-API nicht möglich. Dafür könnte man später einen Bilddienst anbinden.
- **Modell:** Standard Claude Opus 5.5, in den Einstellungen umschaltbar (z. B. Sonnet 5.5 oder Haiku 5.5 für günstigere Übersetzung großer Mengen).

## 5. Fahrplan

1. **v0.1 (jetzt):** alle P1/P2-Funktionen in Grundform, KI-SL als Beta.
2. **v0.2:** Glossar-Verwaltung pro System, Gegner-Statblöcke direkt in den Kampf übernehmen, Handout-Generator.
3. **v0.3:** Spieleransicht (zweites Gerät, nur Lesen), Karten mit Nebel des Krieges.
4. **v0.4:** Sprachein- und -ausgabe am Tisch, KI-SL mit Szenen-Gedächtnis und Spoiler-Schutz aus Gamebook-Kapiteln.
5. **v0.5:** Klangkulisse: Hintergrundmusik nach Stimmung, Atmosphäre-Schleifen und Soundeffekte per Knopf; im Browser erzeugt oder aus eigenen Dateien, KI-Spielleitung wechselt die Stimmung mit (Konzept in VERLAUF.md).
6. **Orakel:** KI arbeitet aus dem Regelwerk eine ganze Kampagne aus (Session Zero, 5 Grundstimmungen, Ideen, Kampagnenbibel, Sitzungsplan).
7. **später:** optionaler Proxy-Server, Mehrgeräte-Sync, Anbindung eines Bildgenerators.
