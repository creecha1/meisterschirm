# Quellen der Klänge

Alle Dateien wurden für die App verkleinert (MP3, Musik 80 kbit/s Stereo, Effekte 96 kbit/s Mono, Lautstärke angeglichen).
Regen und Lagerfeuer sind echte Aufnahmen (siehe unten). Die übrigen Atmosphären (Wind, Brandung, Dröhnen, Herzschlag,
Raumschiff) sind keine Dateien: Sie werden im Browser mit der Web Audio API erzeugt (`js/sound.js`).

## Musik – Kevin MacLeod (incompetech.com), CC BY 4.0

Lizenz: Creative Commons Namensnennung 4.0 – <https://creativecommons.org/licenses/by/4.0/>

| Datei | Titel | ISRC |
|---|---|---|
| `musik/taverne.mp3` | „Master of the Feast“ | USUAN1400019 |
| `musik/dorf.mp3` | „Thatched Villagers“ | USUAN1100720 |
| `musik/mystisch.mp3` | „Mystic Force“ | USUAN1500060 |
| `musik/spannung.mp3` | „Crusade“ | USUAN1100884 |
| `musik/kampf.mp3` | „Five Armies“ | USUAN1100875 |
| `musik/grusel.mp3` | „Gathering Darkness“ | USUAN1100849 |
| `musik/finsternis.mp3` | „Lightless Dawn“ | USUAN1100655 |
| `musik/scifi-erkundung.mp3` | „Ice Flow“ | USUAN1200088 |
| `musik/scifi-kampf.mp3` | „Space Fighter Loop“ | USUAN1100672 |

Namensnennung je Stück: „<Titel>“ Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 License,
http://creativecommons.org/licenses/by/4.0/ – gekürzt, neu kodiert.

## Atmosphären (Aufnahmen) – CC0, von OpenGameArt.org

Zu nahtlosen Schleifen bearbeitet: Ende 2–2,5 s in den Anfang überblendet (gleiche Leistung), Lautheit auf −12 (Regen) bzw. −15 LUFS (Feuer) mit Begrenzer,
MP3 112 kbit/s Stereo. Vorn und hinten je 0,2 s Umlauf-Polster; die App spielt `loopStart`…`loopEnd` (in `js/sound.js`).
Skript: siehe Projektverlauf (makeloop-Verfahren).

| Datei | Original | Seite (Urheber) |
|---|---|---|
| `atmo/feuer.mp3` | fire.wav (29 s, ganzer Ausschnitt) | opengameart.org/content/fireplace-sound-loop („Fireplace Sound loop“, pagdev) |
| `atmo/regen.mp3` | amb_rain_loop_1.wav (Ausschnitt 10–57,5 s) | opengameart.org/content/amb-rain-loop-1 („AMB Rain Loop 1“, kresiek-the-furry) |

## Effekte – CC0 (gemeinfrei), von OpenGameArt.org

Lizenz: CC0 1.0 – <https://creativecommons.org/publicdomain/zero/1.0/> (Namensnennung nicht nötig, hier trotzdem aufgeführt)

| Datei | Original | Paket (Urheber) |
|---|---|---|
| `fx/tuer-auf.mp3` | doorOpen_1.ogg | „50 RPG sound effects“ (Kenney) |
| `fx/tuer-zu.mp3` | doorClose_4.ogg | „50 RPG sound effects“ (Kenney) |
| `fx/knarren.mp3` | creak1.ogg | „50 RPG sound effects“ (Kenney) |
| `fx/schritte.mp3` | footstep00/02/04/06.ogg, aneinandergehängt | „50 RPG sound effects“ (Kenney) |
| `fx/schwert-ziehen.mp3` | sword-unsheathe.wav | „RPG Sound Pack“ (artisticdude) |
| `fx/muenzen.mp3` | coin.wav | „RPG Sound Pack“ (artisticdude) |
| `fx/riese.mp3` | giant1.wav | „RPG Sound Pack“ (artisticdude) |
| `fx/geist.mp3` | shade1.wav | „RPG Sound Pack“ (artisticdude) |
| `fx/schwerthieb.mp3` | blade_01.ogg | „80 CC0 RPG SFX“ (rubberduck) |
| `fx/schloss.mp3` | lock_01.ogg | „80 CC0 RPG SFX“ (rubberduck) |
| `fx/zauber.mp3` | spell_01.ogg | „80 CC0 RPG SFX“ (rubberduck) |
| `fx/feuerzauber.mp3` | spell_fire_01.ogg | „80 CC0 RPG SFX“ (rubberduck) |
| `fx/bruellen.mp3` | creature_roar_01.ogg | „80 CC0 RPG SFX“ (rubberduck) |
| `fx/ketten.mp3` | chain_01.ogg | „80 CC0 RPG SFX“ (rubberduck) |
| `fx/gong.mp3` | gong_01.ogg | „100 CC0 SFX“ (rubberduck) |
| `fx/explosion.mp3` | explosion.ogg | „100 CC0 SFX“ (rubberduck) |
| `fx/schuss.mp3` | shot_01.ogg | „100 CC0 SFX“ (rubberduck) |
| `fx/seltsam.mp3` | weird_01.ogg | „100 CC0 SFX“ (rubberduck) |
| `fx/maschine.mp3` | machine_01.ogg | „100 CC0 SFX“ (rubberduck) |

Paketseiten: opengameart.org/content/50-rpg-sound-effects, /rpg-sound-pack, /80-cc0-rpg-sfx, /100-cc0-sfx
