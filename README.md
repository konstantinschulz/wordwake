# Wordwake

Schnelle Wortspiele, die vergessene Wörter wieder wecken. Eine Progressive Web App (PWA), die sich auf dem iPhone über Safari → Teilen → „Zum Home-Bildschirm“ wie eine App installieren lässt und auch offline läuft.

## Spielmodi

- **Anfangsbuchstabe**: In 30 Sekunden (einstellbar bis 120) möglichst viele Wörter mit einem Buchstaben (Ä/Ö/Ü zählen zu A/O/U).
- **Wortanfang**: Dasselbe mit einer Silbe oder Lautgruppe („Sch…“, „ver…“, „Kr…“).
- **Zungenspitze**: Ein geläufiges, aber nicht alltägliches Wort erscheint als Lückenwort, alle 2 Sekunden kommt ein Buchstabe dazu. Je früher man es errät, desto mehr Punkte (1 + halbe Zahl der noch verdeckten Buchstaben). Jedes andere Wort, das zu den sichtbaren Buchstaben passt, zählt auch.
- **Wortkette**: Jedes Wort beginnt mit dem letzten Teil des vorherigen: Haus → Haustür → Türklinke → Klinkenputzer. Erlaubt sind die Formen, in denen ein Wort in Zusammensetzungen auftritt: mit Fugenelement (Klinke|n|putzer), ohne End-e (Sprache → Sprach|test) und im Umlaut-Plural (Buch → Bücher|regal). Kettenwörter müssen Substantive sein: „planvoll“ oder „kindisch“ werden mit dem Hinweis abgelehnt, dass die Kette Substantive braucht, ebenso Ableitungen wie „Arbeitslosigkeit“ (arbeitslos + igkeit). Zusammensetzungen, die nicht im Wörterbuch stehen, zählen nur, wenn sie in den Untertiteln mehrfach vorkommen; so fällt Erfundenes wie „Planstatt“ heraus. Unbekannte Wörter kann man nach der Runde als eigene Wörter bestätigen, danach zählen sie immer. Weiter geht es mit dem letzten Substantiv in der Grundform (Sprachenvielfalt → Vielfalt, Handgelenks → Gelenk). Ein eigenständiges Wort wird dabei nicht gekürzt (Hausmann → Mann, nicht „Man“; Zeitreise → Reise, nicht „Reis“), und reine Endungen sind kein Kettenglied (Autoren ist nicht Auto + Ren, Kindern nicht Kind + Ern). Gibt es mehrere Lesarten, gewinnt die mit dem Fugenelement, das bei diesem Wort in der Wortliste am häufigsten vorkommt (Kind|er|stube → Stube, Arbeit|s|amt → Amt, nicht Arbeit + Samt), danach die mit dem geläufigsten Glied (Geist|er|haus → Haus, nicht Geist|erhaus). Zufällige Scheinzusammensetzungen wie Plan|tage lassen sich ohne Morphologie-Daten nicht immer erkennen. Startwörter werden nur gewählt, wenn sich mindestens fünf geläufige Substantive anschließen lassen. Steckt man fest, gibt es einen neuen Anfang.

Punkte nach Seltenheit: alltäglich 1, geläufig 2, selten/sehr selten 3. Zusammengesetzte Wörter, die nicht im Wörterbuch stehen, aber in bekannte Teile zerfallen („Socken|schublade“), zählen 2. Unbekannte Wörter kann man nach der Runde selbst bestätigen (1 Punkt). Am Ende zeigt „Wieder wach?“ geläufige Wörter, die man hätte finden können.

## Entwicklung

```sh
nvm use            # Node 24
npm install
npm run dev        # http://localhost:5173
npm run check      # Typprüfung
npm test           # Build + Unit-Tests (Vitest) + Browser-Tests (Playwright, lokal mit installiertem Chrome)
npm run test:unit  # nur die Unit-Tests der Spiellogik, schnell
npm run build      # Ausgabe in dist/
npm run preview    # gebaute App inkl. Service Worker testen
```

Zum Testen auf dem Smartphone im selben WLAN: `npm run dev -- --host`. Auf dem Smartphone die angezeigte Network-Adresse vollständig mit `http://` eingeben, z. B. `http://192.168.1.107:5173`. Ohne das Präfix versuchen manche Browser zuerst HTTPS und erreichen den Entwicklungsserver nicht. Service Worker und Offline-Betrieb funktionieren erst über HTTPS (also nach dem Deployment) oder auf localhost.

## Aufbau

- `src/screens/`: Bildschirme (Start, Ergebnis, Verlauf/Sicherung/Info) und je einer pro Spielart: `SearchGame` (Anfangsbuchstabe, Wortanfang), `TongueGame`, `ChainGame`. Svelte 5
- `src/components/GameShell.svelte`: gemeinsamer Rahmen aller Spiele (Statuszeile, Zeitbalken, Hinweis, Rückmeldung, Eingabe). Alles, was beim Tippen sichtbar sein muss, gehört in den oberen Block.
- `src/lib/clock.svelte.ts`: Countdown einer Runde
- `src/lib/puzzles.ts`: Logik von Zungenspitze und Wortkette
- `src/lib/dictionary.ts`: Wörterbuch laden (pro Anfangsbuchstabe), Wörter prüfen, Komposita zerlegen, Vorschläge
- `src/lib/modes.ts`: Spielmodi (Titel, Beschreibung) und Punkte
- `src/lib/storage.ts`: Verlauf und Einstellungen in `localStorage`, Export/Import als JSON
- `src/sw.js`: Service Worker. `vite.config.ts` setzt beim Build die Liste der App-Dateien ein; kein PWA-Plugin nötig.
- `public/words/*.json`: Wortlisten, erzeugt von `tools/build_words.py`

## Tests

`src/lib/puzzles.test.ts` (Vitest) prüft die Spiellogik gegen die echten Wortlisten: welche Wörter eine Wortkette fortsetzen und womit es weitergeht (z. B. Sprache → Sprachtest → Test, Sprache → Sprachenvielfalt → Vielfalt, Buch → Bücherregal → Regal), was Zungenspitze als Lösung akzeptiert und dass die App nie Wörter der Sperrliste vorschlägt. Neue Grenzfälle am besten dort als Beispiel ergänzen.

`tests/keyboard.spec.ts` stellt sicher, dass die Bildschirmtastatur während einer Runde nie verdeckt, was man beim Tippen braucht: Buchstabe bzw. Wortanfang, Restzeit, Punktzahl, Rückmeldung zum letzten Wort und das Eingabefeld. Geprüft werden alle Spielarten auf vier Handygrößen, je mit einer Tastatur, die die Seite überlagert (wie unter iOS) und die den sichtbaren Bereich verkleinert (wie unter Android). Lokal nutzt Playwright das installierte Google Chrome, in der CI den mitgelieferten Chromium. Schlägt ein Test fehl, wird nicht deployt.

## Wortlisten

`public/words/` steht nicht in git. Die Dateien (etwa 11 MB) werden aus zwei Quellen erzeugt: `npm run build` macht das jedes Mal, `npm run dev` nur, wenn sie fehlen. Von Hand geht es mit `npm run words`. Nötig ist dafür nur Python 3 ohne weitere Pakete. Die Quellen werden einmalig nach `tools/.cache/` geladen. Sie sind im Skript auf feste Commits gepinnt und per SHA-256 geprüft, deshalb ergibt jeder Build dieselben Wortdateien. Für ein Update der Quellen ändert man Commit und Prüfsumme in `tools/build_words.py`.

- Gültige Wörter und Schreibung: [enz/german-wordlist](https://github.com/enz/german-wordlist), CC0
- Häufigkeiten: [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (de_full 2018, OpenSubtitles), CC BY-SA 4.0

**Sperrliste:** Wörter aus `tools/blocklist.txt` (vulgär, beleidigend, diskriminierend, englische Ausreißer aus den Untertiteln) zeigt die App nie von sich aus, also nicht als Rätselwort, als Kettenanfang oder unter „Wieder wach?“. Tippt man sie selbst ein, zählen sie trotzdem, denn es sind echte Wörter. Ein Eintrag mit `*` am Ende sperrt alle Wörter, die so beginnen (`arsch*` sperrt „Arschloch“, aber nicht „Barsch“). Nach einer Änderung `npm run words` ausführen.

**Daten für die Wortkette:** Das Skript legt in jede Wortdatei zusätzlich Zusammensetzungen aus den Untertiteln, die mindestens zweimal vorkommen und sich in bekannte Wörter zerlegen lassen (Feld `a`), und für jedes Bestimmungswort, wie oft welches Fugenelement folgt (Feld `f`, z. B. Kind: -er 336-mal). Das macht die Wortdateien etwas größer (komprimiert insgesamt rund 2,5 MB).

Die erzeugten Dateien in `public/words/` stehen deshalb unter CC BY-SA 4.0. Die Quellenangabe steht auch in der App unter „Verlauf, Sicherung & Info“.

## Veröffentlichen (kostenlos)

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` und veröffentlicht auf GitHub Pages. Einmalig im Repository unter Settings → Pages als Quelle „GitHub Actions“ wählen. Die App liegt dann unter `https://<user>.github.io/wordwake/`. Alle Pfade sind relativ, ein Unterpfad ist also kein Problem.
