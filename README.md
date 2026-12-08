# Wordwake

Schnelle Wortspiele, die vergessene Wörter wieder wecken. Eine Progressive Web App (PWA), die sich auf dem iPhone über Safari → Teilen → „Zum Home-Bildschirm“ wie eine App installieren lässt und auch offline läuft.

## Spielmodi

- **Anfangsbuchstabe**: In 30–120 Sekunden möglichst viele Wörter mit einem Buchstaben (Ä/Ö/Ü zählen zu A/O/U).
- **Wortanfang**: Dasselbe mit einer Silbe oder Lautgruppe („Sch…“, „ver…“, „Kr…“).

Punkte nach Seltenheit: alltäglich 1, geläufig 2, selten/sehr selten 3. Zusammengesetzte Wörter, die nicht im Wörterbuch stehen, aber in bekannte Teile zerfallen („Socken|schublade“), zählen 2. Unbekannte Wörter kann man nach der Runde selbst bestätigen (1 Punkt). Am Ende zeigt „Wieder wach?“ geläufige Wörter, die man hätte finden können.

## Entwicklung

```sh
nvm use            # Node 24
npm install
npm run dev        # http://localhost:5173
npm run check      # Typprüfung
npm test           # Build + Browser-Tests (Playwright, lokal mit installiertem Chrome)
npm run build      # Ausgabe in dist/
npm run preview    # gebaute App inkl. Service Worker testen
```

Zum Testen auf dem Smartphone im selben WLAN: `npm run dev -- --host`. Auf dem Smartphone die angezeigte Network-Adresse vollständig mit `http://` eingeben, z. B. `http://192.168.1.107:5173`. Ohne das Präfix versuchen manche Browser zuerst HTTPS und erreichen den Entwicklungsserver nicht. Service Worker und Offline-Betrieb funktionieren erst über HTTPS (also nach dem Deployment) oder auf localhost.

## Aufbau

- `src/screens/`: die vier Bildschirme (Start, Spiel, Ergebnis, Verlauf/Sicherung/Info), Svelte 5
- `src/lib/dictionary.ts`: Wörterbuch laden (pro Anfangsbuchstabe), Wörter prüfen, Komposita zerlegen, Vorschläge
- `src/lib/modes.ts`: Spielmodi und Punkte. Ein neuer Modus ist ein weiterer Eintrag in `MODES`.
- `src/lib/storage.ts`: Verlauf und Einstellungen in `localStorage`, Export/Import als JSON
- `src/sw.js`: Service Worker. `vite.config.ts` setzt beim Build die Liste der App-Dateien ein; kein PWA-Plugin nötig.
- `public/words/*.json`: Wortlisten, erzeugt von `tools/build_words.py`

## Tests

`tests/keyboard.spec.ts` stellt sicher, dass die Bildschirmtastatur während einer Runde nie verdeckt, was man beim Tippen braucht: Buchstabe bzw. Wortanfang, Restzeit, Punktzahl, Rückmeldung zum letzten Wort und das Eingabefeld. Geprüft werden vier Handygrößen, je mit einer Tastatur, die die Seite überlagert (wie unter iOS) und die den sichtbaren Bereich verkleinert (wie unter Android). Lokal nutzt Playwright das installierte Google Chrome, in der CI den mitgelieferten Chromium. Schlägt ein Test fehl, wird nicht deployt.

## Wortlisten

`public/words/` steht nicht in git. Die Dateien (etwa 11 MB) werden aus zwei Quellen erzeugt: `npm run build` macht das jedes Mal, `npm run dev` nur, wenn sie fehlen. Von Hand geht es mit `npm run words`. Nötig ist dafür nur Python 3 ohne weitere Pakete. Die Quellen werden einmalig nach `tools/.cache/` geladen. Sie sind im Skript auf feste Commits gepinnt und per SHA-256 geprüft, deshalb ergibt jeder Build dieselben Wortdateien. Für ein Update der Quellen ändert man Commit und Prüfsumme in `tools/build_words.py`.

- Gültige Wörter und Schreibung: [enz/german-wordlist](https://github.com/enz/german-wordlist), CC0
- Häufigkeiten: [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (de_full 2018, OpenSubtitles), CC BY-SA 4.0

Die erzeugten Dateien in `public/words/` stehen deshalb unter CC BY-SA 4.0. Die Quellenangabe steht auch in der App unter „Verlauf, Sicherung & Info“.

## Veröffentlichen (kostenlos)

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` und veröffentlicht auf GitHub Pages. Einmalig im Repository unter Settings → Pages als Quelle „GitHub Actions“ wählen. Die App liegt dann unter `https://<user>.github.io/wordwake/`. Alle Pfade sind relativ, ein Unterpfad ist also kein Problem.
