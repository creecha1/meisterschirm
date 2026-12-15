// Was ist neu – neueste Version zuerst. Bei jedem Update oben ergänzen (und VERSION erhöhen).
export const VERSION = "1.32";
export const CHANGELOG = [
  { v: "1.32", d: "Dezember 2026", t: "Welt mit einem Klick", p: [
    "Reiter „Welt“: Schnellknöpfe Alle · NSCs · Orte · Fraktionen · Fäden · Gegenstände · Notizen, jeweils mit Anzahl – nur Typen mit Einträgen erscheinen",
    "Auf jeder Abenteuer-Karte: „Welt: NSCs (n) · Orte (n) · Alles (n)“ – ein Klick öffnet die Welt schon auf dieses Abenteuer und den Typ gefiltert",
    "Der lange Erklärtext ist unter die Liste gewandert (eingeklappt); alles ohne KI und ohne Kosten" ] },
  { v: "1.31", d: "Dezember 2026", t: "Freie Quellen sortiert", p: [
    "„Freie Regelwerke & Abenteuer“ ist jetzt geordnet: Regelwerke · Abenteuer & Gamebooks · Monsterbücher & Erweiterungen",
    "Mit Systemwahl (D&D 5e, Pathfinder 2e, Cthulhu, DSA, Shadowrun, Savage Worlds) – in der Bibliothek ist das System der Kampagne vorgewählt",
    "Nur noch, was wirklich etwas bringt: Regelbücher zum Holen, Abenteuer-Links je System, Monsterbücher; die reinen Verlags- und Wiki-Links („zum Nachschlagen“) sind entfernt" ] },
  { v: "1.30", d: "Dezember 2026", t: "Abenteuer kennen ihr Regelwerk", p: [
    "Beim Hochladen eines Abenteuers oder einer Erweiterung erkennt die App, zu welchem Regelwerk es gehört (D&D 5e, Pathfinder 2e, Cthulhu, DSA) – und sagt es dir",
    "Ist sie unsicher, wählst du es in der Bibliotheksliste unter „gehört zu“; das lässt sich jederzeit ändern",
    "Neue Kampagne „Aus einem Gamebook“: Das passende Regelwerk ist schon vorausgewählt" ] },
  { v: "1.29", d: "Dezember 2026", t: "Freie Regelwerke und Abenteuer", p: [
    "Neu in Bibliothek und Recherche: „Freie Regelwerke & Abenteuer“ – D&D-5e-Regeln (SRD 5.1), Black Flag, Level Up A5E und Monsterbücher mit einem Klick in die Bibliothek holen (freie Lizenzen)",
    "Links zu freien Gamebooks und Abenteuern (Project Aon, Wizards, Basic Fantasy, itch.io, DriveThruRPG, Pathfinder-Regeln, DSA-Wiki)",
    "„Von Internetadresse laden“: PDF, Text oder Webseite direkt in die Bibliothek – wenn die Seite das aus der App zulässt, sonst mit klarer Anleitung",
    "In den Ergebnissen der Netz-Recherche hat jede Quelle den Knopf „In die Bibliothek“" ] },
  { v: "1.28", d: "Dezember 2026", t: "Kampagne mit Regelwerk beginnen", p: [
    "Neue Kampagne: erst Name, dann „Auf welchem Regelwerk basiert die Kampagne?“ (fest eingebaut: D&D 5e, Pathfinder 2e, Cthulhu, DSA; eigenes Buch aus der Bibliothek; anderes mit eigenem Namen; oder später), dann „Wie möchtest du starten?“ – selbst bauen mit Unterstützung, mit dem Orakel oder aus einem Gamebook",
    "Das Regelwerk steht in der Übersicht („Regelwerk: … · ändern“) und lässt sich unter „Bearbeiten“ wechseln; ein gewähltes Buch wird mit der Kampagne verknüpft",
    "Orakel, Charakter-Werkstatt und die KI richten sich nach dem gewählten Regelwerk (Voreinstellung bzw. Kontext „Regelsystem“)" ] },
  { v: "1.27", d: "Dezember 2026", t: "Einfacher vorbereiten und einstellen", p: [
    "Sitzung vorbereiten: ein Abschnitt mit zwei erklärten Wegen („Mit der KI ausarbeiten“ oder „Selbst vorbereiten“ in acht Schritten); der Knopf beim Abenteuer heißt „Plan im Orakel bearbeiten“; die Startseite nennt das Orakel „KI-Planer“",
    "Einstellungen: KI-Zugang steht zuerst, Design weiter unten; Modell und Denktiefe sind unter „Erweitert“ eingeklappt",
    "Neue Nutzer starten mit dem günstigeren Modell Sonnet 5.5; wer schon ein Modell gewählt hat (auch Opus), behält es. Kostenschätzungen nutzen dasselbe Modell wie die Anfragen" ] },
  { v: "1.26", d: "Dezember 2026", t: "Besser am Spieltisch", p: [
    "Live-Modus: Die geplanten Szenen der Sitzung (mit Ziel) stehen jetzt auch ohne Ausarbeitung links und lassen sich abhaken – der Stand bleibt gespeichert",
    "Handy: Die Werkzeuge im Live-Modus tragen Beschriftungen, die Reiter sind kürzer („Live“, „KI leitet“, „Kampf“; „Welt“, „Bücher“) und passen ohne Abschneiden",
    "Das Werkzeug „Spieler“ heißt „Charaktere“ (es zeigt die Charakterbögen)",
    "Suchen klarer benannt: „In den Büchern suchen“ (Bibliothek, mit Knopf zu „Fragen & Suchen“) und „Im Netz recherchieren“" ] },
  { v: "1.25", d: "Dezember 2026", t: "Übersichtlichere Kampagnen-Seite", p: [
    "Kampagnen: nur noch eine Reiter-Leiste – Übersicht · Abenteuer · Welt · Charaktere · Material · Dokumente · Notizen. Orakel liegt unter „Abenteuer“, Handouts, Karten und Klangkulisse unter „Material“; die alten Adressen funktionieren weiter",
    "Der doppelte Knopf „＋ Neues Abenteuer“ oben rechts ist weg (es bleibt der Unterreiter im Reiter Abenteuer)",
    "Charaktere: ein Hauptknopf „＋ Neuer Charakter“ (Schritt für Schritt); „Aus Konzept erzeugen“, „Leerer Bogen“ und „Aus anderer Kampagne übernehmen“ stehen unter „Schneller“",
    "Einheitliche Wörter: „Welt der Kampagne“ statt Kampagnenwissen/-gedächtnis, im Live-Modus heißt der Reiter „Welt“; der Ansicht-Schalter im Menü zeigt jetzt, was gerade eingestellt ist" ] },
  { v: "1.24", d: "Dezember 2026", t: "Pathfinder 2e fest eingebaut", p: [
    "Pathfinder 2e (Player Core, Stufe 1) ist fest eingebaut: sechs Abstammungen, zwölf Klassen, alle Attributssteigerungen (Abstammung, Hintergrund, Klasse, vier frei) und die Rechnungen für Trefferpunkte, Rüstungsklasse, Wahrnehmung, Rettungswürfe, Fertigkeiten, Klassen- und Zauber-SG",
    "Hintergründe, Talente, Zauber und Klassenmerkmale trägst du aus deinem Regelwerk ein (Analyse und KI helfen dabei); offene ORC-Lizenz, Hinweis in der App" ] },
  { v: "1.23", d: "Dezember 2026", t: "Charaktere nach deinem Regelwerk", p: [
    "Charakter-Werkstatt: kleiner Info-Knopf „i“ rechts neben der Überschrift – bei fest eingebauten Regelwerken erklärt er, was eingebaut ist; bei allen anderen (rot markiert) erklärt er, wie man Regelwerk und Charakterbogen hochlädt und analysieren lässt",
    "Neu: einmalige Analyse des eigenen Regelwerks (und optional des Charakterbogens): Schritte, Auswahllisten (Spezies/Klassen/Berufe/Hintergründe mit Seitenzahlen), Werte samt Würfelmethode, Formeln und Bogenvorlage – mit Kostenschätzung vorab, Abbrechen, gespeichert auf dem Gerät",
    "Danach erstellt der Assistent Charaktere nach diesem Buch, auf Wunsch mit KI-Vorschlag für abgeleitete Werte; die Analyse bleibt in der Sicherung erhalten" ] },
  { v: "1.22", d: "Dezember 2026", t: "Charakter-Werkstatt", p: [
    "Neu: Charakter-Werkstatt – unter „Charaktere“ der Unterreiter „＋ Erschaffen“: Schritt für Schritt (Regelwerk, Konzept, Volk, Klasse, Hintergrund, Werte, Fertigkeiten, Ausrüstung, Geschichte, Prüfen)",
    "D&D 5e (SRD 5.1) komplett eingebaut: Völker mit Untervölkern, alle zwölf Klassen, Standardwerte, Punktekauf, Würfeln; alle Werte (Modifikatoren, Trefferpunkte, Rüstungsklasse, Rettungswürfe, Fertigkeiten, Zauber-SG) werden fest berechnet – ohne KI, ohne Buch, ohne Internet",
    "Call of Cthulhu 7 und Das Schwarze Auge 5 als Gerüst (Werte, Würfeln bzw. Eintragen, Rechenformeln); die Listen (Berufe, Spezies …) stehen im eigenen Regelwerk",
    "Optional mit KI: Konzeptvorschläge, Ausrüstung und Geschichte aus Regelwerk und Kampagnenwelt, Regelcheck mit Seitenangaben" ] },
  { v: "1.21", d: "Dezember 2026", t: "Neues Abenteuer als Reiter, Lupe oben rechts", p: [
    "„＋ Neues Abenteuer“ ist jetzt ein Unterreiter im Reiter „Abenteuer“ (neben „Meine Abenteuer“) und kein Fenster mehr; der Knopf rechts in der Kampagnen-Leiste führt dorthin",
    "Der Knopf oben rechts zeigt eine Lupe und heißt „Fragen & Suchen“; am Handy bleibt nur die gut erkennbare Lupe" ] },
  { v: "1.20", d: "Dezember 2026", t: "Neues Abenteuer überall, KI-Modus beim Spielen", p: [
    "Neues Abenteuer: der Knopf „＋ Neues Abenteuer“ steht in der Reiter-Leiste von „Kampagnen“ (auch auf Orakel, Charaktere, Karten …) – leer, mit dem Orakel oder aus einem Buch",
    "Spielen: Die Auswahl der Kampagne bietet jetzt „Die KI leitet“ als anderen Modus (zur KI-Spielleitung)" ] },
  { v: "1.19", d: "Dezember 2026", t: "Texterkennung auf dem Gerät", p: [
    "Eingescannte Bücher lassen sich jetzt auch auf dem Gerät lesen: Texterkennung (Tesseract), kostenlos, ohne Internet – die Seiten verlassen das Gerät nicht (Deutsch, Englisch oder beides)",
    "Der Dialog bietet beide Wege: „Auf diesem Gerät“ (kostenlos, 5–15 Sekunden je Seite) oder „Mit der KI“ (genauer, kostet); mit Probe, Pause und Fortsetzen wie bisher",
    "Das geht jetzt auch mit den kostenlosen KI-Anbietern, die Seiten zu lesen brauchen keinen Schlüssel mehr" ] },
  { v: "1.18", d: "Dezember 2026", t: "Abenteuer aus einem Buch", p: [
    "Neues Abenteuer „Aus einem Buch“: Ein geladenes Abenteuerbuch wird ausgewertet – Bibel, NSCs, Orte und Sitzungsplan; die NSCs und Orte landen in der Welt",
    "Vorher siehst du Abschnitte, Anzahl der KI-Anfragen und die geschätzten Kosten und musst bestätigen; mit Fortschritt und Abbrechen (dann bleibt nichts zurück)",
    "Die Abschnitte liest das günstige Lesemodell, Bibel und Plan dein eigenes Modell; der Plan folgt dem Verlauf des Buches, das Buch dient weiter zum Nachschlagen bei der Ausarbeitung" ] },
  { v: "1.17", d: "Dezember 2026", t: "Geteilter Bildschirm im Live-Modus", p: [
    "Live-Modus ab Tablet-Breite: Vorlesen links, rechts die Reiter „Suchen“, „Stöbern“ und „Dokumente“",
    "Stöbern: Kategorien (NSCs, Orte, Fraktionen, Fäden, Gegenstände, Geheimnisse, Plan & Verlauf, Notizen) als Schalter, Filter und Bereich „Ganze Kampagne“ oder ein einzelnes Abenteuer; Geheimnisse lassen sich abhaken",
    "Dokumenten-Leser: Buch wählen, blättern, Seitenzahl eintippen, im Buch suchen – ohne eine Suche an die KI zu stellen. Fundstellen der Suche öffnen den Leser auf der Seite",
    "Behoben: Beschriftung „Sitzung …“ in Spielleitungs-Hinweisen bei Sitzungen mit Vorbereitung" ] },
  { v: "1.16", d: "Dezember 2026", t: "Neues Menü", p: [
    "Neues Menü mit fünf Punkten: Startseite, Spielen, Kampagnen, Bibliothek, Einstellungen",
    "Alles andere sind Reiter auf der Seite: unter „Kampagnen“ Orakel, Charaktere, Handouts, Karten und Klangkulisse; unter „Spielen“ KI-Spielleitung, Würfel & Kampf und Spieleransicht; unter „Bibliothek“ Recherche, Übersetzen und Glossar",
    "„KI fragen“ ist ein Knopf oben, der auf jeder Seite ein Fenster öffnet (immer leer beim Öffnen; im Live-Modus gibt es weiter die Frage-Zeile dort)",
    "Die Design-Auswahl ist in die Einstellungen gezogen; „Weniger zeigen (Einsteiger)“ blendet die fortgeschrittenen Reiter aus",
    "Alle bisherigen Adressen funktionieren weiter" ] },
  { v: "1.15", d: "Dezember 2026", t: "Welt-Einträge nur im Abenteuer", p: [
    "Welt-Einträge können „nur in diesem Abenteuer“ gelten (Haken beim Bearbeiten, ab zwei Abenteuern): Die KI kennt sie dann nur dort – gut für Geheimnisse und Wegwerf-NSCs" ] },
  { v: "1.14", d: "Dezember 2026", t: "KI fragen leer starten, Menü schließt", p: [
    "„KI fragen“ ist beim Öffnen leer: Das Ergebnisfenster zeigt nur, was in diesem Besuch gesucht wurde, und die KI bekommt keinen Verlauf aus früheren Besuchen",
    "Am Handy schließt das Menü, wenn man daneben tippt oder Esc drückt" ] },
  { v: "1.13", d: "Dezember 2026", t: "Sitzungen im Abenteuer", p: [
    "Die Sitzungen liegen jetzt im Abenteuer: Öffne in „Abenteuer“ die Karte, darin stehen Sitzungen, Rückblick und Dokumente. Den Reiter „Sitzungen“ gibt es nicht mehr",
    "Jedes Abenteuer zählt seine Sitzungen selbst („Rabenfluch · Sitzung 1“); mit nur einem Abenteuer bleibt alles wie bisher",
    "Behoben: Eine vorbereitete Sitzung ohne Plan oder Log verschwand nach dem Neuladen aus der Liste" ] },
  { v: "1.12", d: "Dezember 2026", t: "„KI fragen“ übersichtlicher", p: [
    "Aus „Ideen & Fragen“ wird „KI fragen“ mit zwei Reitern: „Fragen & Suchen“ (Gespräch) und „Generieren“ (NSC, Ort, Gegner … mit optionalem Wunsch)",
    "Oben steht, was die KI gerade kennt (Abenteuer, Welt-Einträge, Bücher); die zwei Schalter heißen jetzt „Regelbücher & Dokumente“ und „Kampagnenwissen“",
    "Bei jeder Antwort sind „In die Welt speichern“ und „Kopieren“ sofort sichtbar, alles andere (Sitzungslog, Kampf, Live, Zeigen) unter „Mehr“",
    "Fragen gehen erst in die Bibliothek (Fundstellen stehen vor der Antwort), dann zur KI – wählbar: „erst Bibliothek, dann KI“, „nur Bibliothek (ohne KI)“ oder „nur KI“. Leeres Gespräch zeigt antippbare Beispielfragen; Generator-Ergebnisse stehen getrennt vom Gespräch und lassen sich einzeln leeren" ] },
  { v: "1.11", d: "Dezember 2026", t: "Abenteuer in Kampagnen", p: [
    "Eine Kampagne besteht aus einem oder mehreren Abenteuern – neuer Reiter „Abenteuer“ zum Anlegen, Umbenennen, Abschließen und Löschen",
    "Jedes Abenteuer hat sein eigenes Orakel (Plan, Ausarbeitung) und eigene Dokumente; Sitzungen, Welt und Live-Auswahl sind nach Abenteuern gegliedert",
    "Abenteuer können aufeinander aufbauen: Beim Abschließen entsteht ein Rückblick, den die KI in späteren Abenteuern kennt",
    "Bestehende Kampagnen werden automatisch zu „Abenteuer 1“, nichts geht verloren" ] },
  { v: "1.10", d: "Dezember 2026", t: "Dokumente der Kampagne, eingescannte Bücher", p: [
    "Neuer Reiter „Dokumente“ in der Kampagne: Bücher hochladen oder aus der Bibliothek verknüpfen – Grundregelwerk, Erweiterungen, Hausregeln, Abenteuer, Tabellen",
    "Die KI sucht nur in den Büchern der Kampagne; ist nichts verknüpft, wie bisher in der ganzen Bibliothek",
    "Eingescannte PDFs werden erkannt und können per KI gelesen werden – mit Probe, Kostenschätzung, Pause und Fortsetzen",
    "Rollen für Dokumente (Grundregelwerk, Erweiterung, Hausregeln, Weltbeschreibung, Abenteuer, Tabellen, Spielermaterial)",
    "Behoben: Mehrere Löschen-Knöpfe und der Vollbild-Knopf der Spieleransicht waren seit dem Emoji-Aufräumen leer" ] },
  { v: "1.9", d: "Dezember 2026", t: "Startseite und Kampagnenwahl", p: [
    "Neue Startseite: Begrüßung der Spielleitung, Spruch des Tages, Weiterspielen, Vorbereiten, Orakel",
    "„Spielen“ fragt zuerst, welche Kampagne heute gespielt wird – läuft schon eine Sitzung, geht es direkt weiter",
    "Behoben: Nach einem Update konnten Symbole fehlen, weil der Browser alte Dateien mischte – die App lädt ihre Dateien jetzt immer frisch" ] },
  { v: "1.8", d: "Dezember 2026", t: "Menü: Vorbereiten und Spielen", p: [
    "Großer Knopf „Spielen“ oben im Menü – öffnet den Live-Modus und zeigt die nächste oder laufende Sitzung",
    "Ordner „Vorbereiten“: Kampagnen, Ideen & Fragen, Orakel, Charaktere, Handouts, Karten, Klangkulisse",
    "Der SL-Assistent heißt jetzt „Ideen & Fragen“; große Vollseiten für Kampf, Spieleransicht und KI-Spielleitung unter „Tisch-Extras“" ] },
  { v: "1.7", d: "Dezember 2026", t: "Werkzeuge am Tisch", p: [
    "Live-Modus mit Werkzeugleiste: Würfel, Kampf, Klang, Zeigen, Spieler",
    "Jedes Werkzeug öffnet eine Schublade am Rand (am Handy von unten) – die Vorlesetexte bleiben sichtbar",
    "Kampf: LP −/+, Zustände, nächster Zug, den Spielern zeigen; Klang: Stimmungen und Effekte; Zeigen: Initiative, Handouts, Bildschirm leeren; Spieler: Werte der Charaktere" ] },
  { v: "1.6", d: "Dezember 2026", t: "Datengröße", p: ["Einstellungen → Daten zeigt, wie viel Platz Kampagnen, Bücher und Sounds im Browser belegen – und wie groß die Sicherungen werden"] },
  { v: "1.5", d: "Dezember 2026", t: "Vorbereiten und Spielen", p: [
    "Kampagnen → Sitzungen ist die Werkbank: Vorlesetexte bearbeiten, ordnen, erzeugen; „Mit KI ausarbeiten“ direkt an der Sitzung; Hinweis „spielbereit“",
    "Live-Modus: Kampagne und Sitzung oben wählen, großes Start/Stop mit Uhr",
    "Stop schreibt „Was bisher geschah“ und schlägt Änderungen an der Welt vor – beim nächsten Mal steht die Zusammenfassung oben unter „Vorlesen“",
    "Auf Tablet und Laptop: Vorlesen links, Nachschlagen oder Kampagne rechts gleichzeitig",
    "„Text zum Vorlesen erzeugen“ im Live-Modus; Notizen sichtbar gespeichert",
    "Am Handy steht oben, welche Seite offen ist" ] },
  { v: "1.4", d: "Dezember 2026", t: "Live-Modus, aufgeräumt", p: [
    "Nur noch drei Reiter: Vorlesen, Nachschlagen, Kampagne",
    "Vorlesen: alle Texte der Sitzung in Reihenfolge, groß und ruhig – Rückblick, Szenen, bereitgelegte Texte, Schluss",
    "Nachschlagen: ein Suchfeld für Regeln und alles aus der Kampagne, dazu „KI fragen“",
    "Kampagne: alles Erarbeitete übersichtlich in Gruppen, mit Filter und Geheimnissen zum Abhaken",
    "Würfel, Initiative und Extras sind raus – dafür gibt es „Würfel & Kampf“" ] },
  { v: "1.3", d: "Dezember 2026", t: "Assistent im Live-Modus", p: [
    "Im Live-Modus direkt den Assistenten fragen – Regeln, Lage, Beschreibungen – mit Vorlesen, Zeigen, Ins Log",
    "Texte aus dem Assistenten mit „Übernehmen → In den Live-Modus“ für die nächste Sitzung bereitlegen",
    "Im Live-Modus unter „Vorbereitete Texte“ zum Vorlesen, einzeln entfernbar" ] },
  { v: "1.2", d: "Dezember 2026", t: "Vorbereitung in 8 Schritten", p: [
    "Je Sitzung schlanke Vorbereitung nach dem „Lazy Dungeon Master“: starker Einstieg, Szenen, 10 Geheimnisse & Hinweise, Orte, NSCs, Gegner, Belohnungen",
    "Die KI füllt auf Wunsch die leeren Felder – Eigenes bleibt",
    "Im Live-Modus: Einstieg, Szenen und Geheimnisse zum Abhaken; Aufgedecktes landet im Log",
    "„Ich hänge fest“ bringt noch nicht aufgedeckte Geheimnisse ins Spiel" ] },
  { v: "1.1", d: "Dezember 2026", t: "Live-Modus", p: [
    "Ein Bildschirm für die laufende Sitzung: Szene mit Vorlesetext, Proben und Dialogen, Szenen blättern",
    "Daneben Schnell-Log, Würfel, Initiative mit „Nächster Zug“ und die NSCs der Kampagne",
    "„Ich hänge fest“: drei Wege, wie es weitergeht, ein Satz zum Vorlesen und ein spontaner Name",
    "„Weiterspielen“ öffnet direkt den Live-Modus" ] },
  { v: "1.0", d: "Dezember 2026", t: "Einfacher und sicherer", p: [
    "Einsteiger-Ansicht mit nur dem Nötigsten, alles andere über „Alle Funktionen zeigen“",
    "Sitzungslog in „Sitzungen“ der Kampagne aufgegangen; Bibliothek und Recherche sowie Übersetzen und Glossar je auf einer Seite",
    "Unter KI-Antworten ein Knopf „Übernehmen“ statt vieler einzelner",
    "Absprachen der Gruppe (Lines & Veils) pro Kampagne – gelten für jede KI-Antwort",
    "X-Card auf der Spieleransicht: Spieler stoppen eine Szene anonym" ] },
  { v: "0.9", d: "Dezember 2026", t: "Kampagnen", p: [
    "Mehrere Kampagnen mit eigener Welt, Sitzungen, Spielern und Material; „Weiterspielen“ öffnet die nächste Sitzung",
    "Die KI fragt, bevor etwas in die Kampagne übernommen wird",
    "Recherche: online suchen mit Quellen, Direktsuche und offizielle Regelquellen",
    "Menü in Ordnern, schlichte Symbole statt bunter Emojis in der ganzen App, Changelog",
    "Komplett zurücksetzen mit Sicherung vorab",
    "Alle Seiten für Handys angepasst, Assistent als Vollbild-Chat" ] },
  { v: "0.8", t: "Orakel: Ausarbeitung", p: [
    "Jede Sitzung spielfertig: Vorlesetexte, Proben, Dialoge, Handouts, Klang",
    "Kampagnenbuch als Druckansicht", "Impressum und Datenschutz" ] },
  { v: "0.7", t: "Das Orakel", p: ["Aus dem Regelwerk eine ganze Kampagne: Grundstimmung, Idee, Kampagnenbibel, Sitzungsplan"] },
  { v: "0.6", t: "KI-Anbieter und Kosten", p: ["Kostenlos über OpenRouter, Groq, Ollama oder eigenen Server", "Kostenzähler und Guthaben-Warnung"] },
  { v: "0.5", t: "Klangkulisse", p: ["Musik, Atmosphären mit echtem Regen und Lagerfeuer, 21 Effekte, eigene Szenen und Dateien"] },
  { v: "0.4", t: "Handouts und Glossar", p: ["Sechs Handout-Arten im Weltstil", "Glossar pro Regelsystem für Übersetzungen"] },
  { v: "0.3", t: "Spieleransicht", p: ["Karten, Handouts und Initiative per QR-Code auf die Geräte der Spieler", "Nebel des Krieges"] },
  { v: "0.2", t: "Designs und Kampf", p: ["Fantasy, Lovecraft und Sci-Fi", "Gegner aus dem Assistenten direkt in den Kampf"] },
  { v: "0.1", t: "Erste Version", p: ["Bibliothek mit Seitenzitat, SL-Assistent, Karten, Charakterbögen, Übersetzen, Würfel, Sitzungslog, KI-Spielleitung"] },
];
