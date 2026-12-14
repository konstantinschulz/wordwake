# Wordwake – Design

Eine Seite, damit die App auch nach vielen kleinen Änderungen aus einem Guss wirkt. Die Werte selbst stehen in `src/app.css`, hier steht, wofür sie da sind.

## Die Idee: ein Himmel, der dämmert

Wordwake heißt „Wörter wecken“. Deshalb ist der Hintergrund ein Nachthimmel, der mit dem Spielen hell wird:

- **Mit dem Wachheitsgrad:** Von 😴 Tiefschlaf bis 🎉 Putzmunter wird das Blau heller, und am Horizont wächst ein warmes Morgenrot (`--level`, 0 bis 1).
- **In der Runde:** Jedes Wort macht den Himmel noch ein wenig heller (`--boost`). Auf dem Ergebnis bleibt das Licht der Runde stehen, auf dem Startbildschirm geht es zurück.
- **Bei einem Erfolg:** Neuer Rekord oder neuer Wachheitsgrad: Hinter der Punktzahl geht eine kleine Sonne auf.

Gesteuert wird das in `src/lib/sky.svelte.ts`, gezeichnet in `body::before` in `src/app.css`. Der obere Teil bleibt immer dunkel genug für helle Schrift.

## Tag und Nacht

Es gibt zwei Himmel: **Nacht** (dunkelblau, helle Schrift) und **Tag** (Morgenhimmel, dunkle Schrift). Bei „Tag“ wird aus einem diesigen Morgen ein klarer, blauer Tag mit warmem Horizont. Standard ist „wie das Gerät“, wählen lässt es sich unter „Verlauf, Sicherung & Info“.

- **So funktioniert es:** `data-theme="light"` am `<html>` tauscht die Werte der Tokens (Block `:root[data-theme='light']` in `app.css`). Ein kleines Skript in `index.html` setzt es vor dem ersten Bild, sonst würde die Seite kurz dunkel aufblitzen. `src/lib/theme.ts` hält es danach aktuell.
- **Regel:** Komponenten verwenden nur die Tokens nach Zweck (`--text`, `--sun-text`, `--field` …), nie feste Farben. Dann stimmen beide Himmel von selbst.

## Grundsätze

1. **Ruhig, warm, freundlich.** Keine grellen Farben, kein Alarmrot, kein Druck. Fehler sind warm (`--warn`), nicht rot.
2. **Eine Hauptaktion pro Bildschirm.** Sie ist sonnengelb und groß (`.btn`). Alles andere ist zurückhaltend (`.btn.ghost`, `.link`).
3. **Daumen und Tastatur zuerst.** Was man beim Tippen braucht, steht oben und wird nie von der Bildschirmtastatur verdeckt (siehe `GameShell.svelte`). Wichtige Knöpfe sind mindestens 44 px hoch.
4. **Bewegung belohnt, lenkt aber nicht ab.** Kurz (0,15–0,3 s), weich auslaufend, nur bei einem Ereignis: ein Wort gefunden, ein Buchstabe aufgedeckt, ein Rekord. Mit „Bewegung reduzieren“ in den Systemeinstellungen ist alles still.
5. **Texte kurz und gendergerecht.** Auf dem Startbildschirm eine Zeile pro Spiel, die Erklärung kommt vor dem Start. Personen neutral oder ausdrücklich („Sie …“, „Er …“), siehe `src/lib/themes.ts`.
6. **Ehrlich über die Wirkung.** Die App sagt, was ein Spiel übt, und verspricht nichts darüber hinaus (siehe „Was steckt dahinter?“). Kein „Gehirn-Booster“, keine Demenz-Versprechen. Hinweise zum Lernen (🌱 Wiedersehen, Gesprächsimpulse) sind leise Karten in `--sun-text`, keine Pop-ups.
7. **Zurück heißt zurück.** Die Zurück-Taste des Handys macht dasselbe wie „‹ Zurück“ in der App: eine Seite zurück, ein offenes Blatt zuerst schließen. Mitten in einer Runde fragt sie erst nach, weil die Geste leicht aus Versehen passiert; die sichere Wahl („Weiterspielen“) ist die Hauptaktion. Neue Bildschirme öffnen mit `nav.open()`, was nur einen Bildschirm ersetzt (Ergebnis statt Runde), mit `nav.replace()` (siehe `src/lib/screen-history.ts`).

## Farben

| Token | Wofür |
| --- | --- |
| `--night`, `--night-2`, `--dusk` | Himmel, von oben nach unten |
| `--sun` | Hauptaktion, Punkte, Rekorde, Fortschritt |
| `--dawn` | Morgenrot, Symbolkacheln (Verlauf mit `--sun`), knappe Zeit |
| `--paper` | helles Papierweiß: Schrift bei Nacht, Auswahl, Eingabefeld (über die Tokens unten) |
| `--mist` | Nebentext, Hinweise, Neutrales |
| `--faint`, `--line` | Flächen und Ränder von Karten und Chips |
| `--ok` | Erfolgsmeldungen |
| `--warn` | Fehler und Hinweise, die etwas brauchen |
| `--tier-1` … `--tier-4` | Wie selten ein Wort ist: alltäglich → selten |

Dazu die Tokens nach Zweck, die zwischen Tag und Nacht wechseln:

| Token | Wofür |
| --- | --- |
| `--text` | normale Schrift |
| `--sun-text`, `--dawn-text` | Sonnen- und Morgenrot als Schriftfarbe (am Tag dunkler, damit lesbar) |
| `--on-accent` | Schrift auf Sonne oder Morgenrot (Knöpfe, Symbolkacheln) |
| `--field`, `--field-text`, `--field-placeholder` | Eingabefeld |
| `--selected`, `--on-selected` | gewählte Option (Zeit pro Runde, Farben) |
| `--surface-hover` | Karte unter dem Finger oder der Maus |
| `--sheet`, `--shade` | Blatt über der Seite und der Schatten dahinter |
| `--frost` | mattierter Streifen unter festen Knöpfen |
| `--sky-1` … `--sky-3`, `--sky-1-lit` … | Himmel schlafend und wach, oben → Horizont |

Neue Farben nur als Token in `app.css`, nie direkt in einer Komponente. Wenn eine Farbe neu dazukommt, braucht sie einen Wert für die Nacht und einen für den Tag.

## Schrift

- **Serif** (`--serif`): **Fraunces**, warm und ein wenig verspielt, mit weich gerundeten Enden (`'SOFT' 100`). Für Überschriften, große Zahlen und Buchstaben im Spiel. Mitgeliefert wird nur der lateinische Teil (62 KB, deckt Deutsch und „“ ab), der Service Worker hält ihn offline bereit. Bis er geladen ist, steht Georgia da.
- **Sans** (`--sans`, die Systemschrift): alles andere.
- **Größen:** Text 1rem; Nebentext 0.85–0.93rem; Überschriften 1.25–1.6rem; App-Titel 2.6rem; Punktzahl am Ende 5rem.

## Formen und Abstände

- **Ecken:** Karten und Eingabe `--radius` (16 px), kleine Kacheln `--radius-small` (10 px), Knöpfe und Chips ganz rund.
- **Abstände:** 8 px zwischen verwandten Dingen (Karten einer Gruppe, Chips), 22–26 px zwischen Abschnitten, 18 px Seitenrand.
- **Spielsymbole:** Kachel 48 px mit Sonnenverlauf. Buchstabenspiele zeigen Buchstaben, die anderen eine Strichzeichnung (`ModeIcon.svelte`), nie Emoji.

## Bewegung

| Token | Wert | Wofür |
| --- | --- | --- |
| `--quick` | 0.15 s | Drücken, Umschalten |
| `--gentle` | 0.3 s | Erscheinen, Umdrehen |
| `--ease-out` | weich auslaufend | fast alles |

Die Momente: Chip erscheint (`.pop`), „+3“ steigt über der Punktzahl auf, Buchstabe dreht sich um (Zungenspitze), Sonne geht auf (Rekord), der Himmel wird heller (1–1,6 s).

## Prüfen

Nach Änderungen an der Optik Screenshots auf Handygröße (390 × 844) ansehen: Startbildschirm, Spiel, Ergebnis, Tagesrätsel und Abzeichen. Jeweils bei Nacht und bei Tag, einmal ohne gespielte Runden und einmal mit hohem Wachheitsgrad. Die Browser-Tests prüfen, dass die Tastatur nichts Wichtiges verdeckt (`tests/keyboard.spec.ts`).

**Barrierefreiheit:** `tests/a11y.spec.ts` prüft jeden Bildschirm in beiden Himmeln mit axe-core (WCAG 2.1 AA). Neue Farben also immer bei Tag *und* Nacht prüfen; `--ok` und `--warn` sind im Tag-Himmel deshalb dunkler. Gedämpfte Einträge (noch nicht erreichte Stufen) werden mit `--mist` leiser, nicht mit `opacity`, sonst reicht der Kontrast nicht. Grafiken, die etwas aussagen (Buchstabenkacheln, Fortschrittspunkte), bekommen `role="img"` und eine Beschreibung.

**Großer Text und Zoom:** Bei 200 % Zoom ist ein Handy nur noch etwa 195 px breit. Nichts darf dann seitlich überstehen: Flex- und Grid-Spalten mit Text brauchen `min-width: 0` bzw. `minmax(0, 1fr)`, lange Wörter trennen (`hyphens: auto` am `body`). Unter 300 px Breite treten auf dem Start die Symbole zurück.
