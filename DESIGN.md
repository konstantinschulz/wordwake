# Wordwake – Design

Eine Seite, damit die App auch nach vielen kleinen Änderungen aus einem Guss wirkt. Die Werte selbst stehen in `src/app.css`, hier steht, wofür sie da sind.

## Die Idee: ein Himmel, der dämmert

Wordwake heißt „Wörter wecken“. Deshalb ist der Hintergrund ein Nachthimmel, der mit dem Spielen hell wird:

- **Mit dem Wachheitsgrad:** Von 😴 Tiefschlaf bis 🎉 Putzmunter wird das Blau heller, und am Horizont wächst ein warmes Morgenrot (`--level`, 0 bis 1).
- **In der Runde:** Jedes Wort macht den Himmel noch ein wenig heller (`--boost`). Auf dem Ergebnis bleibt das Licht der Runde stehen, auf dem Startbildschirm geht es zurück.
- **Bei einem Erfolg:** Neuer Rekord oder neuer Wachheitsgrad: Hinter der Punktzahl geht eine kleine Sonne auf.

Gesteuert wird das in `src/lib/sky.svelte.ts`, gezeichnet in `body::before` in `src/app.css`. Der obere Teil bleibt immer dunkel genug für helle Schrift.

## Grundsätze

1. **Ruhig, warm, freundlich.** Keine grellen Farben, kein Alarmrot, kein Druck. Fehler sind warm (`--warn`), nicht rot.
2. **Eine Hauptaktion pro Bildschirm.** Sie ist sonnengelb und groß (`.btn`). Alles andere ist zurückhaltend (`.btn.ghost`, `.link`).
3. **Daumen und Tastatur zuerst.** Was man beim Tippen braucht, steht oben und wird nie von der Bildschirmtastatur verdeckt (siehe `GameShell.svelte`). Wichtige Knöpfe sind mindestens 44 px hoch.
4. **Bewegung belohnt, lenkt aber nicht ab.** Kurz (0,15–0,3 s), weich auslaufend, nur bei einem Ereignis: ein Wort gefunden, ein Buchstabe aufgedeckt, ein Rekord. Mit „Bewegung reduzieren“ in den Systemeinstellungen ist alles still.
5. **Texte kurz und gendergerecht.** Auf dem Startbildschirm eine Zeile pro Spiel, die Erklärung kommt vor dem Start. Personen neutral oder ausdrücklich („Sie …“, „Er …“), siehe `src/lib/themes.ts`.

## Farben

| Token | Wofür |
| --- | --- |
| `--night`, `--night-2`, `--dusk` | Himmel, von oben nach unten |
| `--sun` | Hauptaktion, Punkte, Rekorde, Fortschritt |
| `--dawn` | Morgenrot, Symbolkacheln (Verlauf mit `--sun`), knappe Zeit |
| `--paper` | Text, Eingabefeld |
| `--mist` | Nebentext, Hinweise, Neutrales |
| `--faint`, `--line` | Flächen und Ränder von Karten und Chips |
| `--ok` | Erfolgsmeldungen |
| `--warn` | Fehler und Hinweise, die etwas brauchen |
| `--tier-1` … `--tier-4` | Wie selten ein Wort ist: alltäglich → selten |

Neue Farben nur als Token in `app.css`, nie direkt in einer Komponente.

## Schrift

- **Serif** (`--serif`, auf Apple-Geräten New York, sonst Georgia): Überschriften, große Zahlen, Buchstaben im Spiel.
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

Nach Änderungen an der Optik Screenshots auf Handygröße (390 × 844) ansehen: Startbildschirm, Spiel, Ergebnis und Abzeichen, einmal ohne gespielte Runden und einmal mit hohem Wachheitsgrad. Die Browser-Tests prüfen, dass die Tastatur nichts Wichtiges verdeckt (`tests/keyboard.spec.ts`).
