# Dart-Abend: Projektdokumentation

Stand: 27.11.2026. Diese Dokumentation beschreibt, was die App kann, wie sie aufgebaut ist und wie man sie betreibt und weiterentwickelt. Sie ist für Julius und für jeden geschrieben, der später am Code weiterarbeitet (auch eine KI).

## Inhalt
1. [Überblick](#1-überblick)
2. [Architektur](#2-architektur)
3. [Dateien und Ordner](#3-dateien-und-ordner)
4. [Einrichtung und Betrieb](#4-einrichtung-und-betrieb)
5. [Funktionen](#5-funktionen)
6. [Datenmodell](#6-datenmodell)
7. [Wichtige Abläufe im Code](#7-wichtige-abläufe-im-code)
8. [Admin-Modus](#8-admin-modus)
9. [Kamera](#9-kamera)
10. [Ansagen und Sprachpakete](#10-ansagen-und-sprachpakete)
11. [Sicherheit und Datenschutz](#11-sicherheit-und-datenschutz)
12. [Bekannte Grenzen](#12-bekannte-grenzen)
13. [Weiterentwickeln, Testen, Änderungen einspielen](#13-weiterentwickeln)
14. [Fehlersuche](#14-fehlersuche)

---

## 1. Überblick
Dart-Abend ist ein kostenloser Online-Dartcounter für Freunde, die in verschiedenen Räumen spielen. Man braucht kein Konto: Ein Match hat einen Code, wer ihn kennt, kann zuschauen oder (mit Spielercode) mitspielen. Die App läuft im Browser und lässt sich aufs Handy installieren (PWA).

Gebaut mit: reinem HTML, CSS und JavaScript in einer Datei (`index.html`), Supabase als Datenbank und für Live-Updates, Vercel als Hosting, GitHub als Quelle. Der Code wurde mit Claude geschrieben.

## 2. Architektur

```
 Handy / PC (Browser)                      Supabase                  Vercel
 ┌────────────────────┐   Daten + Live    ┌──────────────┐         ┌─────────┐
 │ index.html (App)   │ <───────────────> │ Tabelle      │         │ liefert │
 │ Rechnen im Browser │   Realtime        │ "matches"    │         │ die     │
 └─────────┬──────────┘                   │ + Funktionen │         │ Dateien │
           │  Kamera-Bild direkt          │ ev_push/pop  │         │ aus     │
           └──── WebRTC zwischen Geräten  └──────────────┘         │ GitHub  │
                 (Signalisierung über                              └─────────┘
                  Supabase-Broadcast)
```

- **Kein eigener Server.** Die ganze Logik läuft im Browser. Supabase speichert nur.
- **Ein Match = eine Zeile** in der Tabelle `matches`. Der Spielstand ist eine Liste aller geworfenen Darts; alles andere (Restpunkte, Leg, Satz, Sieger, Schnitt) wird daraus berechnet (`calc()`).
- **Live-Sync:** Jedes Gerät hört per Supabase Realtime auf Änderungen der Zeile und zeichnet neu.
- **Kamera:** Bild geht direkt von Gerät zu Gerät (WebRTC), nicht über Supabase. Supabase dient nur zum Verabreden (Signalisierung).
- **Es gibt keine Benutzerkonten.** Wer ein Spieler ist, ergibt sich aus Name und Spielercode.

## 3. Dateien und Ordner

| Pfad | Inhalt |
|---|---|
| `index.html` | Die komplette App (ca. 1800 Zeilen: CSS, HTML-Grundgerüst, JavaScript) |
| `stats.js` | Statistik-Engine und Darstellung der Statistik-Seiten (reine Rechnung, ohne Datenbank; `Stats` im Browser, `require` in Node-Tests) |
| `config.js` | Supabase-URL und öffentlicher Schlüssel, optional TURN-Zugang für die Kamera |
| `manifest.json` | App-Beschreibung für die Installation auf dem Homescreen |
| `sw.js` | Minimaler Service Worker (macht installierbar, speichert nichts zwischen) |
| `aufnehmen.html` | Seite zum Aufnehmen der eigenen Stimme (`/aufnehmen.html`, Zusatzpaket `?zusatz`, Zahlenpaket `?zahlen`, Namenspaket `?namen`) |
| `ton/` | `sprache.wav/json` (Hauptpaket), `sprache2.wav/json` (Zusatzpaket), `sprache3.wav/json` (Zahlenpaket), `sprache4.wav/json` (Namen) |
| `icons/` | App-Symbole |
| `docs/` | Diese Dokumentation und die Update-Anleitungen |
| `README.md` | Kurzbeschreibung |

### Aufbau von `index.html` (grob von oben nach unten)
- **CSS** (Farben als Variablen, Kacheln, Tastenfeld, Dartscheibe).
- **Start und Hilfsfunktionen:** Verbindung zu Supabase, `route`, `$`, `esc`.
- **Spielregeln:** `calc(cfg, ev)` berechnet alles aus Einstellungen und Wurfliste.
- **Startbildschirm** (`home`), **Neues Match** (`newView`), **Beitreten** (`joinView`).
- **Matchansicht** (`matchView`, Tastenfeld, Wurfprotokoll, Endscreen `endView`).
- **Statistik:** Ranking, Profile, Heatmap, Duelle, Verlauf (`statsView`, `profile`, `board`, `duelView`, `histView`).
- **Training:** Einstellungen, Ablauf, Auswertung (`tsetup`, `trainRun`, `tcalc`, `tstat`, `tsave`).
- **Admin:** Login, Spieler, Matches, Daten, Changelog, Editor (`adm…`, `ae…`, `autoClean`, `CHANGELOG`).
- **Match-Verwaltung:** erstellen, öffnen, beitreten, speichern (`create`, `openMatch`, `joinCode`, `dart`, `undo`, `sync`, `save`).
- **Ton:** Ansagen und Sprachpaket (`phrases`, `speak`, `loadPack`).
- **Einstellungen** (`setPanel` mit Reitern).
- **Kamera und Clips** (`startCam`, `camJoin`, `mkPc`, `clip…`).
- **Hauptzeichnen:** `render()` wählt je nach Zustand die Ansicht.

## 4. Einrichtung und Betrieb

### Erstmalige Einrichtung
1. **Supabase-Projekt** anlegen (kostenlos). Tabelle `matches` mit den Spalten `id` (text, Primärschlüssel), `state` (jsonb), `finished` (boolean), `created_at`, `updated_at`. Realtime für die Tabelle einschalten. Row Level Security mit offenen Regeln für Lesen, Einfügen, Ändern (siehe 11).
2. **`config.js`** mit der Projekt-URL und dem öffentlichen (publishable) Schlüssel füllen.
3. **GitHub-Repository** und **Vercel**-Projekt verbinden. Jeder Push auf `main` baut automatisch neu (ca. 1 Minute).
4. Seite im Browser öffnen, am Handy „Zum Homescreen hinzufügen".

### Einmalige SQL-Schritte in Supabase (SQL Editor, Run)
- **Löschen erlauben** (für „Endgültig löschen" im Admin):
  `create policy "matches delete" on public.matches for delete using (true);`
- **Sicheres Eintragen** (verhindert verlorene Würfe bei zwei Geräten): das SQL steht im Admin-Bereich unter **Daten → Sicheres Eintragen** (Knopf „SQL kopieren", dann „Funktion testen"). Ohne diesen Schritt speichert die App wie früher den ganzen Spielstand.

### Änderungen einspielen
Datei auf GitHub ändern oder hochladen und „Commit". Vercel veröffentlicht automatisch. Seite mit Strg+Shift+R neu laden.

## 5. Funktionen

### Spielen
- 301, 501 oder eigene Startzahl (2 bis 1501).
- Legs und Sätze frei einstellbar, 1 bis 4 Spieler.
- Check-out je Spieler: Straight, Double oder Master Out (Handicap möglich).
- Eintragen Dart für Dart (Single, Double, Triple, 25, Bull, 0). Zurücknehmen des letzten Darts.
- Bust und Leg-/Matchgewinn werden erkannt und angezeigt.
- Rematch mit einem Tipp.
- Beitreten zeigt laufende Matches (zuletzt aktiv innerhalb der Aufräum-Zeit, Standard 10 Minuten), per Tipp ohne Code zuschauen; die Code-Eingabe bleibt.
- Match-Code zum Zuschauen und separater Spielercode zum Mitspielen. Mehrere Geräte können eintragen.
- Zuschauer sehen live mit (nur lesen).
- Bildschirm bleibt an (Wake Lock), Vibration optional.
- **Checkout-Hilfe** (Einstellung „Checkout anzeigen"): Bei Double Out kommt der Weg aus einer üblichen Checkout-Tabelle (`CHT` in `index.html`, 41 bis 170, z. B. 141 = T20 T19 D12). Reste bis 40 spielen auf das beste erreichbare Doppel (Rangfolge `DR`: D20, D16, D10, D8 …). Mit weniger als drei Darts übrig wird nur ein Weg gezeigt, der in die verbleibenden Darts passt. Für Master und Straight Out gilt weiter die einfache Suche (`routeAny`).
- **Chat im Match:** Knopf links unten (💬), Fenster mit Namensfeld und Nachricht. Nachrichten laufen live über einen Supabase-Broadcast-Kanal `chat<Match-ID>`, nichts wird gespeichert; wer später beitritt, sieht frühere Nachrichten nicht. Zuschauer können schreiben. Das Fenster liegt in `#chatRoot` außerhalb von `#app`, damit getippter Text beim Neuzeichnen bleibt.
- Jeder Bereich hat eine eigene Adresse: `#/neu`, `#/beitreten`, `#/training`, `#/training/lauf`, `#/ranking`, `#/profil/<name>`, `#/verlauf[/<name>]`, `#/duell/<a>/<b>`, `#/admin`; ein Match hat `?m=CODE` (mit `&p=` Spielercode). Zurück/Vorwärts des Browsers und der Handy-Geste gehen durch die Bereiche, Neuladen bleibt im Bereich, Links sind teilbar. Im laufenden Match fragt Zurück nach; offene Fenster (Einstellungen, Kamera-Zuordnung) schließen zuerst.

### Live-Kamera
- Kamera starten, Zoom (optisch oder digital), zwei Kameras gleichzeitig.
- Kamera einem Spieler zuordnen; diese Kamera wird dann beim Wurf des Spielers gezeigt. Ohne Zuordnung die eigene.
- Replay-Clips vom Wurf, speicherbar.

### Ansagen
- Deutsche Sprachausgabe (Browserstimme) oder die eigene Stimme (Aufnahmen), Lautstärke einstellbar.
- **Klick** beim Eintragen jedes Darts (selbst erzeugter Ton, einstellbar unter Einstellungen → Ton).
- Ansagen: Punktzahl jeder Aufnahme nach dem dritten Dart (einstellbar: jede, nur ab 100, aus), Rest, Check-out-Hinweis, Bust, Leg gewonnen „mit dem 1., 2. oder 3. Dart", Match gewonnen.

### Statistik
Rechenregeln (Kurzfassung, Einzelheiten in der Spezifikation): Eine Bust-Aufnahme zählt 0 Punkte und nur die geworfenen Darts. Ein Checkout-Versuch ist jeder Dart bei einem Rest, der mit einem Dart checkbar ist (je nach Modus). Der Rest-Typ ist das einfachste Feld (Single vor Double vor Triple). Die Scoring-Phase endet über 170. Mehr als zwei Spieler werden als Tabelle mit allen Spielern dargestellt, Gegnerwerte (Punish Quote) beziehen sich dann auf alle anderen. Angenommen (nicht vorgegeben): 57/60-Trefferrate bezieht sich auf alle Aufnahmen, 301 und eigene Startzahlen zählen im selben Bereich wie 501, der Bereich „Vorsprung“ gilt für beide Spieler des Spiels, und „Bester Game-Average“ der Formkurve ist der beste Wert der letzten 100 Legs.
- **Endscreen:** drei Seiten nach der Spezifikation vom 02.12.2026 (Übersicht, Details, Checkout mit Zählern, Heatmap und Wurfverteilung). Berechnung und Darstellung stehen in `stats.js`.
- **Profil, Tab „Statistik“:** dieselben Werte über alle Spiele eines Spielers (ohne Gegnerspalte), Filter nach Modus (Double, Master, Straight, Vorsprung) und Zeitraum (letzte 10/30/100 Legs, dieses Jahr, gesamt), dazu Formkurve je Modus.
- **Spielvorstellung:** Solange im Match noch kein Dart eingetragen ist, zeigt eine Karte (`introCard`, Berechnung `Stats.intro`) Average (Form der letzten 100 Legs im Modus), Siegrate (alle Spiele), Checkout Rate im Modus, beste Felder (ab 3 Versuchen; Double Out nur Doppel, Master Out Doppel und Triple, Straight Out Single, Doppel und Triple), Clutch Faktor im Modus, 180er und den Direktvergleich. Average, Checkout Rate und Clutch beziehen sich auf den Modus des jeweiligen Spielers. Ausblendbar, in den Einstellungen abschaltbar (`S.intro`).
- **Verlassen:** Der Zurück-Button im laufenden Match (`leaveAsk`) und die Zurück-Geste fragen Mitspieler, ob sie das Match wirklich verlassen wollen; Zuschauer und beendete Matches werden nicht gefragt.
- **Vorsprung:** Im Neuen Match lässt sich ein Spieler mit 100 Punkten weniger starten (`cfg.sp`, z. B. `[401, 0]`). Solche Legs bilden für Spiellevel und Formkurve einen eigenen Bereich.
- **Ranking** sortierbar, mit Verlaufsdiagramm (Punkt antippen oder mit der Maus darüberfahren zeigt Name, Average und Matchnummer).
- **Profil** je Spieler: Kennzahlen, Dartscheibe mit Trefferverteilung (Heatmap) und **Tabellenansicht**, Duelle gegeneinander, Matchverlauf.
- Spieler lassen sich im Ranking ausblenden (ihre Matches zählen für die Gegner weiter), einzelne Matches im Verlauf separat; alles lässt sich wieder einblenden.

### Training
Modi: Finishing, Scoring, Zielfeld, Legs. Werte nur im Profil-Reiter „Training", nicht im Ranking.

### Einstellungen
Reiter Ton, Anzeige, Kamera, Mehr (dort der Zugang zum Admin-Bereich).

### Installation (PWA)
Auf dem Homescreen wie eine App; ohne Zwischenspeicher, daher immer aktuell.

## 6. Datenmodell

Tabelle `matches` (eine Zeile pro Eintrag):

| Spalte | Bedeutung |
|---|---|
| `id` | Match-Code (Text), Trainings beginnen mit `TR-`, Sonderzeile `_CONFIG` |
| `state` | JSON mit dem gesamten Spielstand (siehe unten) |
| `finished` | `true`, sobald es einen Sieger gibt |
| `created_at`, `updated_at` | Zeitstempel, `updated_at` steuert das Aufräumen |

### `state` eines Matches
```json
{
  "cfg": { "start": 501, "legs": 3, "sets": 1, "players": ["Ann","Ben"], "outs": ["double","double"], "sp": [401, 0] },   // sp (optional): abweichende Startzahl je Spieler (Vorsprung)
  "ev":  [[3,20],[1,5],[0,0]],   // jeder Dart: [Multiplikator, Zahl]; 0,0 = Fehlwurf, [2,25] = Bull
  "ph":  "…",                      // Hash des Spielercodes
  "vc":  "…",                      // Zuschauercode
  "v":   12,                       // Versionszähler (sicheres Eintragen)
  "ops": ["a1b2…"],                // zuletzt verarbeitete Schreib-IDs (gegen Doppelbuchung)
  "del": 1, "auto": 1              // im Papierkorb (auto = automatisch aufgeräumt)
}
```
Alles andere (Restpunkte, Besuche, Legs, Sieger, Statistik) berechnet `calc()` jedes Mal neu aus `cfg` und `ev`. Dadurch ist „Zurücknehmen" einfach ein `pop()` auf der Wurfliste.

### Training
`id = TR-xxxxxx`, `state = { tr: {name, kind, rule, ev, o, …} }`, `finished = false`. Wird aus Ranking, Verlauf und Vorschlägen herausgefiltert.

### `_CONFIG`
Eine Sonderzeile mit globalen Einstellungen: `hp` (ausgeblendete Spieler im Ranking), `hm` (ausgeblendete Matches), `hs` (ausgeblendete Vorschläge), `ac` (Minuten bis zum automatischen Aufräumen, 0 = aus).

## 7. Wichtige Abläufe im Code

### Wurf eintragen (`dart` → `sync` → `sqPump`)
1. Der Dart wird sofort lokal an `match.st.ev` angehängt und gezeichnet (fühlt sich sofort an).
2. `sync()` stellt den Schreibauftrag in eine Warteschlange, `sqPump()` sendet die Aufträge nacheinander an die Datenbankfunktion `ev_push` (bzw. `ev_pop` beim Zurücknehmen).
3. Die Datenbank hängt den Dart **atomar** an die Wurfliste an. So gehen Würfe von zwei Geräten nicht gegenseitig verloren.
4. Die Antwort enthält den echten Spielstand; er ersetzt den lokalen, wenn keine weiteren Aufträge offen sind. Außerdem wird `finished` abgeglichen.
5. Jeder Auftrag hat eine ID (`ops`), damit ein Wiederholen nach Verbindungsfehler keinen Dart doppelt anlegt (bis zu 4 Versuche).
6. **Rückfall:** Fehlt die Funktion in Supabase, oder scheitert alles, speichert die App wie früher den ganzen Spielstand (`save()`).
7. Das Live-Update (Realtime) ignoriert veraltete Stände (Versionszähler `v`) und Stände, während eigene Aufträge noch laufen.

### Spielstand berechnen (`calc`)
Geht die Wurfliste durch, bildet Besuche (je 3 Darts), prüft Bust, Check-out-Regel, Leg- und Satzgewinn und liefert Spieler, wer dran ist und den Sieger. Reine Funktion ohne Seiteneffekte; daran hängen fast alle Tests.

### Adressen und Zurück (Router)
`render()` ruft nach dem Zeichnen `syncUrl()` auf: Aus dem aktuellen Zustand (Match, Training, `view`) wird die passende Adresse gebildet (`wantUrl`). Weicht sie von der Browser-Adresse ab, legt die App einen Verlaufseintrag an (`pushState`); führt die neue Adresse zum vorherigen Eintrag zurück (etwa der „‹ Start"-Knopf), geht sie stattdessen einen Schritt zurück. Beim Zurück/Vorwärts des Browsers (`popstate`) liest `applyUrl()` die Adresse und stellt den Zustand her (Match öffnen, Bereich anzeigen, Ranking-Daten nachladen). Fenster werden beim Zurück nur geschlossen (die App geht danach per `history.go(1)` wieder vor), ebenso bei „Match verlassen?" mit Abbrechen.

### Zeichnen (`render`)
Setzt den ganzen Bildschirm aus Textbausteinen neu zusammen, abhängig von `match`, `TS` (Training), `view` und Admin-Zustand. Danach werden Ansagen (`hear`) und Clips (`clipWatch`) angestoßen.

### Automatisches Aufräumen (`autoClean`)
Läuft beim Start und alle 2 Minuten. Offene Matches ohne Aktivität länger als eingestellt kommen in den Papierkorb (`del`+`auto`). Ein gleichzeitiger Wurf wird durch eine Prüfung auf `updated_at` nicht überschrieben. Beendete Matches bleiben immer. Neue Aktivität holt ein Match zurück.

## 8. Admin-Modus
Zugang: Einstellungen → Mehr → Admin-Bereich, Passwort **6789**. Reiter:

- **Spieler:** umbenennen (in allen Matches und Trainings; bei vorhandenem Namen werden beide zusammengeführt), löschen, im Ranking ausblenden/einblenden.
- **Matches:** Liste mit Filter (Alle, Beendet, Offen, Training, Papierkorb). Pro Eintrag: öffnen, **bearbeiten** (einzelne Würfe, Spielernamen, Regeln, Leg-Ergebnisse), in den Papierkorb, wiederherstellen, endgültig löschen.
- **Daten:** Überblick, automatisches Aufräumen (Aus, 10, 30 Min, 1 h, 3 h), Aufräumen alter offener Matches, Papierkorb leeren, **Sicherung** als Datei, SQL für „Endgültig löschen" und „Sicheres Eintragen" mit Funktionstest.
- **Changelog:** zwei Ansichten, „Website" und „Admin-Bereich", nach Datum. Er steht in der Konstante `CHANGELOG` in `index.html` und wird bei jeder Änderung ergänzt.

**Wichtig:** Das Passwort wird nur im Browser geprüft (Hash im Code). Das ist keine echte Sicherheit, sondern eine Schranke gegen Versehen. Wer die Supabase-Daten direkt anspricht, braucht kein Passwort (siehe 11).

## 9. Kamera
- **Technik:** WebRTC. Das Bild geht direkt zwischen den Geräten. Abgemacht wird über den Supabase-Kanal `cam<Match-ID>` (Broadcast).
- **Zuordnung:** Beim Start wählt man einen Spieler (oder keinen). Nachricht `{t:'as', p}` teilt die Zuordnung den anderen mit. Beim Zuschauen zeigt die App die Kamera des werfenden Spielers, sonst die eigene.
- **Clips:** Pro sichtbarer Kachel läuft ein Zwischenspeicher; nach dem Wurf lässt sich der Clip ansehen und speichern. Beim Speichern (`clipSnap`) wird die älteste laufende Aufnahme per `requestData()` ausgelesen, ohne sie zu stoppen. (Früher wurde sie gestoppt und neu gestartet, dadurch wurden spätere Clips nur so lang wie der Abstand zwischen zwei Aufnahmen, oft ca. 4 Sekunden.)
- **Zurück in der App:** Beim Wiederöffnen (`visibilitychange`, `pageshow`, `online`) läuft `comeBack()`: Videos werden neu abgespielt, die eigene Kamera wird neu gestartet, wenn ihre Spur beendet wurde (`restartCam`), hängende oder eingefrorene Verbindungen werden geschlossen und per erneutem `hello` neu aufgebaut, und der Match-Stand wird nachgeladen.
- **Grenzen:** In manchen Netzen (Mobilfunk, strenge Router) klappt die direkte Verbindung nicht. Dann hilft ein TURN-Server (`TURN_APP` in `config.js`, z. B. kostenlos bei metered.ca). Funktioniert nur über https.

## 10. Ansagen und Sprachpakete
- Ohne Pakete spricht die Browser-Sprachausgabe (TTS).
- **Hauptpaket:** `ton/sprache.wav` + `ton/sprache.json` (eine lange Aufnahme, die JSON enthält die Schnittstellen je Ansage).
- **Zusatzpaket:** `ton/sprache2.wav/json` mit `dart1`, `dart2`, `dart3`, `bust`.
- **Zahlenpaket:** `ton/sprache3.wav/json` mit den Zahlen 0 und 21 bis 99 (ohne 25) und den neu aufgenommenen 2, 3, 4, 5. Aufnehmen mit `/aufnehmen.html?zahlen` (83 Begriffe, in Etappen möglich). Die Pakete werden in der Reihenfolge 1, 2, 3 geladen, spätere überschreiben gleiche Schlüssel.
- **Namenspaket:** `ton/sprache4.wav/json` mit „gegen“, „Game on“ und den Namen der Mitspieler (Schlüssel `nm_<name>`, Umlaute ae/oe/ue). Namen tippt man auf `aufnehmen.html?namen` ein und kann sie später ergänzen. Beim Öffnen eines eigenen Matches (einmal pro Match und Gerät, nur vor dem ersten Dart) wird „<Name> gegen <Name>“ und „Game on“ gesprochen; fehlt ein Name, wird „Spieler eins/zwei“ genommen. Aufgenommene Namen werden auch bei „Leg für“, „Satz für“, „Spiel, Satz und Match“ und beim Checkout-Hinweis genutzt. Schalter: Einstellungen › Ton › Begrüßung mit Namen
- Fehlt die Zahl einer Aufnahme (unter 100) im eigenen Paket, bleibt die Ansage still, damit keine Gerätestimme dazwischenkommt.
- Aufnehmen: `/aufnehmen.html` (Hauptpaket) oder `/aufnehmen.html?zusatz`. Die Seite erzeugt zwei Dateien zum Herunterladen; diese in `ton/` hochladen und die alten ersetzen.
- Fehlt ein Baustein, fällt die App für diese Ansage auf TTS zurück. Ausnahme: Ist ein Paket aktiv und `bust` fehlt, bleibt „Bust" still, damit nicht mitten im Satz die Stimme wechselt.

## 11. Sicherheit und Datenschutz
- Der Schlüssel in `config.js` ist ein **öffentlicher** Schlüssel und darf im Code stehen. Geheime Schlüssel (service_role) gehören **nie** ins Repository.
- Die Datenbank ist bewusst offen (jeder mit dem Schlüssel kann lesen, schreiben, löschen). Das ist für private Nutzung mit Freunden gedacht. Wer den Link und den Code nicht kennt, findet ein Match praktisch nicht, aber es ist kein Schutz gegen gezielten Missbrauch.
- Spielercodes werden als Hash gespeichert; Zuschauercodes sind kurz und einfach.
- Das Admin-Passwort schützt nur die Oberfläche.
- Kamera-Bilder gehen direkt zwischen den Geräten, nicht über einen Server (außer ein TURN-Server vermittelt).
- Wer mehr Schutz will, müsste Anmeldung und strengere Regeln (RLS) in Supabase einführen.

## 12. Bekannte Grenzen
- Wenn zwei Geräte gleichzeitig den **Gewinnwurf** eintragen, kann ein Dart zu viel im Match stehen.
- „Zurücknehmen" entfernt den zuletzt eingetragenen Dart, auch wenn ihn das andere Gerät geworfen hat.
- Admin-Bearbeitung eines Matches, das gerade live gespielt wird, kann Würfe überschreiben.
- Keine Konten: Namen sind frei wählbar, Schreibweisen müssen übereinstimmen (Admin kann zusammenführen).
- Kamera kann in manchen Netzen ohne TURN nicht verbinden.
- Der Code liegt in einer großen Datei; das ist unübersichtlich, aber einfach zu veröffentlichen.
- Getestet wurde mit simulierter Datenbank und im Browser; echte Geräte, schlechte Netze und Zwei-Handy-Betrieb nur durch Ausprobieren.

## 13. Weiterentwickeln
<a id="13-weiterentwickeln"></a>

### Regeln für Änderungen
- Änderungen immer klein halten und danach auf Testgerät prüfen.
- Neue Funktionen im **Changelog** (`CHANGELOG` in `index.html`) und hier in der Doku nachtragen.
- Spielstand-Format (`state`) abwärtskompatibel halten: alte Matches müssen weiter laden.
- Wer schreibt, muss `del`/`auto` im Blick haben (Papierkorb) und `updated_at` pflegen (Aufräumen).

### Tests
Es gibt keine automatischen Tests im Repository. Bisher wurden Skripte mit Node und einer simulierten Datenbank sowie Browser-Screenshots genutzt: Spielregeln (`calc`), Admin-Funktionen, Aufräumen, Training, sicheres Eintragen mit Konflikten und Verbindungsfehlern. Falls das Projekt wächst, lohnt es sich, diese Skripte ins Repository (`tests/`) zu legen.

### Mögliche Verbesserungen
- `index.html` in mehrere Dateien aufteilen (CSS, Spiel, Kamera, Statistik, Training, Admin).
- Echte Anmeldung und Datenbankregeln, falls die App öffentlicher wird.
- Wettkampf-Modi (Cricket, Around the Clock), Turnier-Modus.
- Automatische Tests und eine Staging-Umgebung.

## 14. Fehlersuche

| Problem | Ursache / Lösung |
|---|---|
| Seite zeigt Altes | Strg+Shift+R, oder App auf dem Handy schließen und neu öffnen |
| „Speichern fehlgeschlagen" | Verbindung prüfen; die App versucht es erneut und speichert zur Not den ganzen Stand |
| Würfe fehlen bei zwei Geräten | „Sicheres Eintragen" einrichten (Admin → Daten, SQL in Supabase), dann „Funktion testen" |
| „Endgültig löschen" tut nichts | Löschregel in Supabase fehlt (SQL aus Abschnitt 4) |
| Kein Kamerabild | https nötig, Berechtigung erlauben, ggf. TURN eintragen; beide im selben Match? |
| Ansagen mit falscher Stimme | `ton/sprache.*` fehlt oder liegt nicht im Ordner `ton/`; Seite neu laden |
| Homescreen-Symbol fehlt | App vom Homescreen entfernen und neu hinzufügen (Icons liegen in `icons/`) |
| Match ist weg | Vermutlich automatisch aufgeräumt: Admin → Matches → Papierkorb → Wiederherstellen; Einstellung unter Daten |
| Neues Match lässt sich nicht öffnen | Alte Matches aus Version 1 sind nicht kompatibel |


## Training: Statistik der Legs
- Für Trainingseinheiten der Art „Legs“ nutzt `stats.js` dieselbe Engine wie bei den Spielen (`Stats.trainData` / `trainHtml`), jede Einheit ist ein Ein-Spieler-Match mit `cfg.players = [Name]`.
- Getrennt nach Modus (Double/Master/Straight Out) und filterbar nach den letzten 10/30/100 Legs. Spiellevel und Form nutzen die Historie der Trainingseinheiten (je Modus, letzte 100 Legs).
- Weggelassen, weil sie einen Gegner brauchen: Punish Quote, Clutch Faktor, Leg-Siegrate, Legs mit/gegen Anwurf, Leg-Konvertierung.
- Neu überall: **Median Leg** (Median der Leg-Averages).

## Spielstand im Clip
- Bei eingeschalteter Option (`clipOv`, Standard an) werden die Clips nicht direkt vom Kamera-Stream, sondern von einer Leinwand aufgenommen: Kamerabild plus Spielstand-Anzeige (`ovGet`, `ovBox`). Gezeichnet wird mit ca. 25 Bildern pro Sekunde, der Stand wird bei jedem Bild aus `match.st` gelesen.
- Maximale Breite 1280 px. Kostet etwas Leistung und Akku; läuft der Browser im Hintergrund, kann das Zeichnen gedrosselt werden (ruckeliger Clip). Ohne Leinwand-Unterstützung wird wie vorher direkt aufgenommen.

## Cliplänge in der Datei (mp4Fix)
- MediaRecorder schreibt MP4 als Stream (fragmentiert) mit Dauer 0 im Kopf (`mvhd`, `tkhd`, `mdhd`, kein `mehd`). Manche Galerien (z. B. Samsung) zeigten dann nur die Länge des ersten Teils (ca. 4 s), obwohl das Video länger lief.
- `mp4Fix(blob)` in `index.html` summiert die Bilddauern aus den `moof`/`trun`-Boxen und trägt die Dauer in die Kopf-Boxen und ein `mehd` ein (Version 0 und 1). Bei jedem unerwarteten Aufbau wird die Datei unverändert gelassen. WebM (Firefox) wird nicht angepasst.

- **Nachlauf:** Clips enden `CLIP_POST` (3 s) nach dem Eintragen der Aufnahme. Weil die Punkte meist erst nach dem dritten Dart eingegeben werden, zeigt die eingebrannte Anzeige sonst während des ganzen Wurfs noch den alten Stand.

- **Clipende:** Der MP4-Muxer des Browsers gibt ein Stück erst am nächsten Schlüsselbild aus. Mit dem Standardabstand (ca. 4 s) fehlte am Ende des Clips bis zu 4 s. `videoKeyFrameIntervalDuration: 1000` setzt den Abstand auf 1 s (Browser ohne diese Option ignorieren sie).

## Clips im Training
- Die Clip-Logik (`clipNow`, `clipStart`, `clipWatch`) arbeitet auf dem aktuellen Match **oder** der Trainingseinheit `TS`. Ausgelöst wird nach jeder abgeschlossenen Aufnahme, der „Gewinn-Clip“ ist der Clip der letzten Aufnahme, wenn die Einheit beendet ist.
- Die eingebrannte Anzeige (`ovModel`/`ovBox`) zeigt bei Legs das Scoreboard wie im Match (mit „Training ·“ vor dem Format), bei Finishing, Scoring und Zielfeld zwei Zeilen mit den passenden Werten.

## Training mit Kamera-Gerät
- Das Trainingsgerät speichert die Einheit (`TR-…` in `matches`, `state.tr`) nach jedem Dart. „Zweites Gerät als Kamera verbinden“ speichert sie sofort und zeigt den Code.
- Beitreten mit dem Code (`joinTrain`) lädt die Einheit, hört per Realtime (`postgres_changes`, Kanal `tr<id>`) auf Änderungen und zeigt sie im Zuschauermodus (`TS.watch`, ohne Eingabe). Kamera und Clips laufen auf diesem Gerät (`clipStart`, Anzeige aus `TS`). Es gibt keine Kameraverbindung zwischen den Geräten.
- Beide Geräte treten dem Kamerakanal `cam<TR-id>` bei (`camJoin`), wie im Match. Das Gerät ohne Kamera sieht das Bild des anderen als Kachel und nimmt davon selbst Clips auf (`clipSources` nimmt auch fremde Kacheln).

## Absturz-Schutz
- Trainingseinheiten werden nach jedem Dart gespeichert. `trainCand()` findet die letzte nicht beendete Einheit (12 h) und `trainResume()` setzt sie fort; die Statistik zählt dabei nur vollständige Legs, ein angefangenes Leg wird beim Fortsetzen weitergespielt.
- Die eingebrannte Clip-Aufnahme nutzt höchstens 960 px Breite, 20 Bilder/s und 0,8 bis 1,2 MBit/s, um Speicher und Encoder zu schonen.

## Profile anlegen
- Ein Profil entsteht normalerweise automatisch durch Matches oder Trainings. Namen ohne Spiele stehen in `_CONFIG.state.pl` (Liste der Anzeigenamen) und werden von `loadKnown` als Vorschläge ergänzt; Ranking und Profilseite zeigen sie, sobald es Daten gibt. Nach Umbenennen/Zusammenführen in der Admin-Ansicht bleibt `pl` unverändert.
