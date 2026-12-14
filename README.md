# Wordwake

Schnelle Wortspiele, die vergessene Wörter wieder wecken. Eine Progressive Web App (PWA), die sich auf dem iPhone über Safari → Teilen → „Zum Home-Bildschirm“ wie eine App installieren lässt und auch offline läuft.

## Spielmodi

- **Tagesrätsel**: Jeden Tag ein Wort, für alle dasselbe, ohne Zeitdruck. Der erste Buchstabe ist zu sehen. Weitere lassen sich aufdecken, und jeder falsche Versuch deckt einen auf. Je weniger Buchstaben man braucht, desto besser. Tippfehler, Wörter falscher Länge und unbekannte Wörter zählen nicht als Versuch. Das Ergebnis lässt sich teilen, ohne das Wort zu verraten (⬜ aufgedeckt, 🟧 ohne Hilfe erraten). Dazu kommen die Tage in Folge.
  - **Ohne Server:** Das Datum wählt das Wort aus einer festen, von Hand ausgesuchten Liste (`src/lib/daily-words.ts`, 455 Wörter), ebenso die Reihenfolge der Buchstaben. So sind alle Ergebnisse eines Tages vergleichbar. Nr. 1 war der 15. Dezember 2026, der Tag wechselt um Mitternacht Ortszeit.
  - **Wortliste:** Wörter nie umsortieren oder entfernen, sonst ändert sich das Rätsel vergangener Tage. Neue Wörter kommen ans Ende. Ein Test prüft, dass das Wörterbuch alle kennt.
- **Anfangsbuchstabe**: In 30 Sekunden (einstellbar bis 120) möglichst viele Wörter mit einem Buchstaben (Ä/Ö/Ü zählen zu A/O/U).
- **Wortanfang**: Dasselbe mit einer Silbe oder Lautgruppe („Sch…“, „ver…“, „Kr…“).
- **Zungenspitze**: Ein geläufiges, aber nicht alltägliches Wort erscheint als Lückenwort, alle 2 Sekunden kommt ein Buchstabe dazu. Je früher man es errät, desto mehr Punkte (1 + halbe Zahl der noch verdeckten Buchstaben). Jedes andere Wort, das zu den sichtbaren Buchstaben passt, zählt auch. Die Schwierigkeit wächst mit (`src/lib/difficulty.ts`): Wie oft ein seltenes statt eines geläufigen Wortes kommt, richtet sich nach der Trefferquote der letzten etwa 40 Rätsel. Bei 50 % oder weniger sind es 20 % seltene Wörter, bei 90 % oder mehr 90 %, dazwischen anteilig; neue Spielerinnen und Spieler beginnen bei der Hälfte. Ziel ist, dass man die meisten Wörter errät, aber nicht alle. Fachwörter kommen nicht als Rätsel: seltene Wörter, deren Bedeutung im Wiktionary mit einem medizinischen oder naturwissenschaftlichen Fachgebiet beginnt und die aus dem Griechischen oder Lateinischen stammen oder eine typische Fachendung haben (Anamnese, Hypophyse, Amyloidose; Verstauchung bleibt). Getippt zählen sie weiter. Etwa jedes fünfte Rätselwort ist eine Rolle gegen das Klischee: Pilotin, Ingenieurin, Bürgermeisterin, aber auch Erzieher oder Krankenpfleger (`ROLE_WORDS` in `src/lib/themes.ts`). Sie kommen mit einer kurzen Umschreibung, die mit „Sie …“ oder „Er …“ beginnt. So ist „Erzieher“ ein Mann in der Kita und keine männliche Form, die für alle steht. Sonst kommen Personen nur in der weiblichen Form vor: Männliche Personenwörter, zu denen es eine weibliche Form gibt (Fotograf, Bauarbeiter, Arzt), stellt die Zungenspitze nicht als Rätselwort. In den Themenrätseln stehen neutrale Wörter, wo alle gemeint sind (Fachkraft, Bezugsfachkraft, Bezugsperson). Als Startwort der Wortkette taugen Rollenwörter nicht, weil kaum ein Kompositum mit „Ingenieurin“ oder „Erzieher“ beginnt.
- **Wortkette**: Jedes Wort beginnt mit dem letzten Teil des vorherigen: Haus → Haustür → Türklinke → Klinkenputzer. Erlaubt sind die Formen, in denen ein Wort in Zusammensetzungen auftritt: mit Fugenelement (Klinke|n|putzer), ohne End-e (Sprache → Sprach|test) und im Umlaut-Plural (Buch → Bücher|regal). Kettenwörter müssen Substantive sein: „planvoll“ oder „kindisch“ werden mit dem Hinweis abgelehnt, dass die Kette Substantive braucht, ebenso Ableitungen wie „Arbeitslosigkeit“ (arbeitslos + igkeit). Zusammensetzungen, die nicht im Wörterbuch stehen, zählen nur, wenn sie in den Untertiteln mehrfach vorkommen; so fällt Erfundenes wie „Planstatt“ heraus. Unbekannte Wörter kann man nach der Runde als eigene Wörter bestätigen, danach zählen sie immer. Weiter geht es mit dem letzten Substantiv in der Grundform (Sprachenvielfalt → Vielfalt, Handgelenks → Gelenk). Ein eigenständiges Wort wird dabei nicht gekürzt (Hausmann → Mann, nicht „Man“; Zeitreise → Reise, nicht „Reis“), und reine Endungen sind kein Kettenglied (Autoren ist nicht Auto + Ren, Kindern nicht Kind + Ern). Gibt es mehrere Lesarten, gewinnt die mit dem Fugenelement, das bei diesem Wort in der Wortliste am häufigsten vorkommt (Kind|er|stube → Stube, Arbeit|s|amt → Amt, nicht Arbeit + Samt), danach die mit dem geläufigsten Glied (Geist|er|haus → Haus, nicht Geist|erhaus). Den Aufbau der meisten Wörter kennt die App aus dem Wiktionary: Haus|frieden|s|bruch geht nach „Haus“ mit Bruch weiter, Hand|werk|er mit Werk; Lehnwörter wie Plantage oder Handy und Wörter mit einem anderen Bestimmungswort wie Buche|n|wald, Zeitung|s|artikel oder Handel|s|schiff zählen nicht. Für Wörter ohne Wiktionary-Angabe (etwa Klinkenputzer oder Komposita aus den Untertiteln) greifen die Regeln oben. Beginnt ein Wort mit einem längeren eigenständigen Substantiv, ist das der erste Teil: Muss|heirat, Museum|s|dach und Maler|arbeiten gelten nicht nach „Mus“ bzw. „Mal“, Kinder|garten und Bücher|regal (Formen des Glieds) schon. Ein Verb zählt mit seinem Stamm: Spiel|platz (spielen) nach „Spiel“ und Deck|mantel (decken) nach „Decke“ wie Deck|farbe, aber nicht Baller|mann (ballern) nach „Ball“. Weibliche und männliche Formen gelten beide (Staatsanwalt, Staatsanwältin), und es geht in der getippten Form weiter (Staatsanwältin → „Anwältin…“); nach einer weiblichen Form zählen auch Komposita mit der Grundform, mit der sie meist gebildet werden (Anwältin → Anwaltskanzlei). Als Vorschlag erscheinen beide Formen zusammen als ein Wort, die weibliche zuerst („Staatsanwältin · Staatsanwalt“), und keine, wenn eine davon schon in der Kette steht. Ebenso schlägt die App von Wörtern derselben Wurzel nur eines vor: nach „Farbe“ Farbfernsehen oder Farbfernseher, nicht beide, und nach „Gedankenleser“ in der Kette kein Gedankenlesen mehr. Getippt zählen sie alle. Ein Verb, das wie das Glied anfängt, ist kein Kompositum damit: gründen ist nicht Grün + „den“, also gehört Gründungsurkunde nicht hinter „Grün“. Steht ein Wort im Wörterbuch, darf es auch auf ein selteneres, aber bekanntes Substantiv direkt nach dem Glied enden (Dorf|anger); von einem Kompositum aus den Untertiteln zählt auch die andere Numerusform (Schimmelsporen belegt, also gilt auch Schimmelspore). Wörter, die keine Komposita sind, werden gar nicht zerlegt: Mustang, Polster, Mailänder oder Mutmaßen setzen „Mus“, „Pol“, „Mai“ und „Mut“ nicht fort. Startwörter werden nur gewählt, wenn sich mindestens fünf geläufige Substantive anschließen lassen. Weil diese Prüfung viele Wortdateien braucht, stehen die guten Startwörter fertig in `src/lib/chain-starts.ts` (gut 400, nach Buchstaben); so braucht die erste Kette nur eine Datei. `npm run chain-starts` berechnet die Liste neu, `src/lib/chain-starts.test.ts` prüft, dass sie noch stimmt (ein paar Ausfälle nach einem neuen Wiktionary-Dump sind erlaubt). Fällt auch der App nach einem Glied kein geläufiges Wort ein (Feuerlöscher → „Löscher“), sagt sie das gleich und bietet den Weg zurück zum vorherigen Glied an (↩ Feuer), ohne Punktabzug: das Wort bleibt in der Kette und zählt. Steckt man sonst fest, gibt es einen neuen Anfang. Mit `?start=Feuer` in der Adresse beginnt die erste Kette mit einem festen Wort, für Tests oder um eine gemeldete Kette nachzuspielen. Nach der Runde zeigt „Wieder wach?“ ein paar Wörter, mit denen es nach dem letzten Glied hätte weitergehen können, geläufige zuerst; jedes davon besteht dieselbe Prüfung wie ein getipptes Wort. Seltene Wörter schlägt die App nur vor, wenn sie in den Untertiteln mindestens zweimal vorkommen und Wiktionary sie nicht als selten, veraltet oder regional kennzeichnet (Klinkenputzer ja, Mauermann nein); tippt man sie selbst, zählen sie trotzdem.

**Themenrätsel** spielen wie Zungenspitze, mit Fachbegriffen und einer kurzen Umschreibung unter dem Lückenwort:
- **Gleichstellung**: von Frauenwahlrecht und Gleichberechtigung bis Lohnlücke, Sorgearbeit und Ehegattensplitting.
- **Kita & Kindheit**: der Fachwortschatz der frühen Kindheit, von Eingewöhnung, Bindung und Feinfühligkeit bis Partizipation, Lerngeschichte und Reggiopädagogik. Gedacht für Erwachsene, die beruflich oder aus Interesse mit kleinen Kindern zu tun haben.

Jede Liste hat über 100 Begriffe (Gleichstellung 108, Kita & Kindheit 131), damit sich auch nach mehreren Runden wenig wiederholt; innerhalb einer Runde kommt keiner doppelt. Nach der Runde stehen die nicht erratenen Begriffe mit ihrer Umschreibung da. Die Listen stehen in `src/lib/themes.ts`. Ein Test prüft, dass keine Umschreibung ihren Begriff verrät.

**Wortkette für Kinder** (4 bis 6 Jahre), zum gemeinsamen Spielen:
- Eine erwachsene Person liest vor, das Kind sagt das nächste Wort, die erwachsene Person tippt es ein.
- Es gibt keine Zeit, und die Schrift ist größer.
- Die Startwörter kommen aus der Kinderwelt (Sonne, Ball, Hund, Garten).
- Ausgedachte Wörter aus dem Glied und einem bekannten Substantiv zählen mit einem Punkt (Sonne → Sonnenpinguin → Pinguin…), denn Wörter erfinden gehört zum Spracherwerb.
- **Gesprächsimpulse** für die erwachsene Person (`src/lib/talk.ts`): nach jedem zweiten Wort und nach jedem ausgedachten eine kleine Frage oder Anregung mit kurzer Begründung, etwa „Was ist das eigentlich: Sonnenblume?“ oder „Was kann Sonnenpinguin? Und wo wohnt es?“. Die Vorlagen brauchen keinen Artikel, weil die App bei ausgedachten Wörtern nicht weiß, ob der, die oder das. Abschalten lassen sie sich vor dem Start; die Wahl wird gespeichert.
- Statt eines Rekords gibt es eine Belohnung (`src/lib/rewards.ts`). Oben im Bild wächst ein Tier mit der Zahl der Wörter: 🌱 → 🐣 (1) → 🐰 (3) → 🦊 (6) → 🦉 (10) → 🐉 (15) → 🦄 (20). Jede neue Stufe wird bejubelt. Nach der Runde zeigt das Ergebnis das Tier groß mit einem lobenden Spruch, einen Stern pro Wort und eine eigene Würdigung für ausgedachte Wörter. Auch eine Runde ohne Wörter bekommt ein freundliches Wort.

Punkte nach Seltenheit: alltäglich 1, geläufig 2, selten/sehr selten 3. Zusammengesetzte Wörter, die nicht im Wörterbuch stehen, aber in bekannte Teile zerfallen („Socken|schublade“), zählen 2. Unbekannte Wörter kann man nach der Runde selbst bestätigen (1 Punkt). Am Ende zeigt „Wieder wach?“ geläufige Wörter, die man hätte finden können.

**ss statt ß:** Wer „Strasse“ oder „Fussball“ tippt (Schweiz, Tastaturen ohne ß), bekommt das Wort mit ß, wenn nur dieses ein Wort ist (`withEszett` in `src/lib/dictionary.ts`); „Masse“ bleibt „Masse“. In Zungenspitze und Tagesrätsel zählt die ss-Schreibung der Lösung auch, obwohl sie einen Buchstaben länger ist.

Nach- und Vornamen zählen nicht (Merkel, Klinkhammer). Wörter, die auch etwas anderes bedeuten (der Hausmann, der Wagner), bleiben.

**Erster Start:** Ohne Runde und Tagesrätsel zeigt der Startbildschirm einen kurzen Hinweis, womit man anfangen kann (Tagesrätsel, dann Zungenspitze, die ein „Tipp“-Schild trägt). Nach der ersten Runde verschwindet er.

**Speichern:** Klappt das Speichern nicht (Speicher voll oder im privaten Modus gesperrt), steht auf jedem Bildschirm ein Hinweis mit dem Weg zur Sicherung, statt dass Fortschritt still verloren geht. Unter „Sicherung“ steht, wie viel belegt ist (eine Runde mit 20 Wörtern: etwa 1,4 KB; Browser erlauben etwa 5 MB); ab 80 % bittet die App um eine Sicherung. Die installierte App bittet den Browser außerdem, die Daten dauerhaft zu behalten (`navigator.storage.persist()`).

**Datenschutz und Impressum** (`src/screens/Privacy.svelte`, verlinkt vom Start und unter „Über Wordwake“): was auf dem Gerät bleibt und was wohin geht (GitHub Pages, Erinnerungsdienst nur wenn eingerichtet, Meldungen je nach `FEEDBACK_URL`). Das Impressum kommt aus der Repository-Variable `IMPRINT` (Name, Anschrift, Kontakt, mehrzeilig; lokal `VITE_IMPRINT` in `.env.local`, Zeilenumbrüche dort als `\n`). Ohne sie gibt es keinen Impressum-Abschnitt. Der Text ist nach bestem Wissen geschrieben, aber keine Rechtsberatung: bitte selbst prüfen, ob er für die eigene Veröffentlichung reicht.

**Wörter, die wiederkommen** (`src/lib/review.ts`): Ein Wort, das man bei Zungenspitze oder einem Themenrätsel nicht erraten hat, kommt nach 1, 3 und 7 Tagen in einer Runde derselben Art wieder, markiert mit „🌱 Wiedersehen“. Höchstens drei pro Runde, jedes zweite Rätsel, dazwischen neue Wörter. Erkennt man es zu jedem Termin, ist es „Jetzt wach 🌅“ und fällt aus der Liste; verpasst man es wieder, beginnt es von vorn. Erraten vor dem Termin zählt nicht als Wiedersehen. Die Übersicht hinter der Fortschrittskarte zeigt „Wörter, die gerade aufwachen“ mit ihren Terminen. Gespeichert in `SavedState.review`, beim Import gewinnt der Stand des Geräts.

**Kurz erklärt:** Nach der Runde stehen seltene Wörter (geläufig sind Stufe 1 und 2) mit einer kurzen Bedeutung aus dem Wiktionary da: verpasste Rätselwörter in „Wieder wach?“, gefundene und vorgeschlagene unter „Kurz erklärt“ (höchstens 6), und jedes angetippte seltene Wort im Wort-Fenster. Die Bedeutungen stehen in eigenen Dateien `public/words/<buchstabe>.meanings.json` (zusammen etwa 5 MB, komprimiert unter 2 MB), die erst nach einer Runde geladen werden; die Wortdateien bleiben so klein wie vorher. Aufgenommen sind nur Wörter, die die App auch selbst zeigen darf (Stufe 3, und Stufe 4, wenn sie noch gebraucht werden), mit den ersten ein bis zwei Bedeutungen, gekürzt auf 100 Zeichen.

**Was steckt dahinter?** (`src/screens/About.svelte`, verlinkt vom Startbildschirm und unter „Über Wordwake“): was die Spiele üben, was die Forschung dazu sagt, wo sie aufhört (kein Beleg für allgemeines „Gehirntraining“), mit geprüften Quellen. Neue Aussagen dort nur mit nachgeprüfter Quelle, sonst ausdrücklich als Idee kennzeichnen.

**Fortschritt über die Runde hinaus** (`src/lib/progress.ts`): Er wird ganz aus dem gespeicherten Verlauf berechnet, deshalb wirkt er auch für alte Runden und Sicherungen.
- **Wachheitsgrad:** Er wächst mit allen verschiedenen Wörtern, die man je gefunden hat, von 😴 Tiefschlaf über 🥱 Gähnen und ☕ Erster Kaffee bis 🎉 Putzmunter (ab 4000 Wörtern).
- **Abzeichen:** 22 Stück, zum Beispiel Serien (3, 7, 30 Tage), Kettenreaktion (10 Glieder), Wortlawine (20 Wörter in einer Runde), Geistesblitz (ein Rätselwort früh erraten), Nachteule, Sonntagsrunde, Tausendsassa (1000 Punkte) und eigenen Rekord geschlagen.
- **Startbildschirm:** Eine Karte zeigt Wachheitsgrad, Fortschrittsbalken, Serie, Runden und Abzeichen. Sie führt zur Übersicht mit allen Stufen und Abzeichen. Offene Abzeichen sind grau, mit dem, was es dafür braucht.
- **Nach der Runde:** Neue Abzeichen und ein neuer Wachheitsgrad erscheinen dort.

**Erinnerung** (freiwillig, unter „Verlauf, Sicherung & Info“): Nach 5 Tagen ohne Runde meldet sich Wordwake einmal mit einem kleinen Witz oder einer Wortkuriosität. Danach erst wieder nach der nächsten Pause.
- **Ausgeschaltet** ist sie, bis man sie selbst einschaltet. Dann bleibt alles still, und kein Server erfährt etwas.
- **Ohne Server, wo es geht:** Der Browser weckt den Service Worker ab und zu (Periodic Background Sync). Er zeigt die Mitteilung selbst, wenn die letzte Runde lange genug her ist.
- **Mit Erinnerungsdienst, wo nötig (optional):** Safari auf iPhone und iPad (Home-Bildschirm-App, ab iOS 16.4) und Firefox können das nicht selbst. Für sie gibt es einen kleinen Cloudflare Worker in `worker/` (Web Push). Er kennt nur die Push-Adresse des Geräts und das Datum der letzten Runde. Einmal täglich prüft er mit derselben Logik, ob eine Erinnerung fällig ist, und schickt dann eine leere Push-Nachricht. Den Witz sucht der Service Worker selbst aus. Beim Ausschalten vergisst der Dienst das Gerät, ebenso wenn der Push-Dienst meldet, dass es die Adresse nicht mehr gibt. Einrichten: [worker/README.md](worker/README.md). Ohne die Variablen `PUSH_URL` und `VAPID_PUBLIC_KEY` baut die App ohne den Dienst und erwähnt ihn nicht.
- **Daten für den Service Worker:** Den Zeitpunkt der letzten Runde legt die App im Cache `wordwake-meta` ab, weil der Service Worker localStorage nicht lesen kann.
- **Gemeinsame Logik:** Entscheidung und Witze stehen in `src/lib/reminder.js`. Die App importiert die Datei, der Build fügt sie in `sw.js` ein.
- **Verfügbarkeit:** Ohne Dienst geht es in Chrome und Edge auf Android, wenn die App installiert ist. Mit Dienst auch auf dem iPhone, in Firefox und in Chrome auf dem Desktop. Wo es nicht geht, erklärt die App das statt eines Schalters.
- **Tests:** `tests/progress.spec.ts` löst das Wecken und eine Push-Nachricht über das DevTools-Protokoll aus. Er prüft, dass die Mitteilung einmal kommt, kein zweites Mal für dieselbe Pause und nie ohne Zustimmung. `worker/src/index.test.ts` prüft den Dienst: VAPID-Signatur, nur erlaubte Herkunft und Push-Dienste, eine Erinnerung pro Pause, Löschen verschwundener Geräte.

**Eigene Sperrliste und Meldungen:** Nach der Runde lässt sich jedes Wort antippen, das die App angenommen oder vorgeschlagen hat:
- **Soll ab jetzt nicht mehr gelten** sperrt es auf diesem Gerät. Es zählt dann in keinem Spiel mehr und wird nie vorgeschlagen, auch nicht als Rätselwort oder Kettenanfang. Unter „Verlauf, Sicherung & Info“ lässt sich die Sperre aufheben. Die Sperrliste kommt mit in die Sicherung.
- **Melden …** merkt das Wort mit einem Grund (kein echtes Wort, Name, anstößig, falsches Kettenglied …), einer freiwilligen Anmerkung und dem Zusammenhang vor („Wortkette · nach Klinke · weiter mit Hammer“). Vorgemerkte Meldungen schickt man gebündelt ab, direkt nach der Runde oder unter „Verlauf, Sicherung & Info“. Jede Meldung nennt die App-Version, damit klar ist, auf welchem Stand sie entstand.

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

Das Aussehen (Himmel, der mit dem Spielen dämmert, Tag und Nacht, Farben, Schrift, Bewegung) beschreibt [DESIGN.md](DESIGN.md). Die Überschriften-Schrift Fraunces steht unter der SIL Open Font License (`public/licenses/Fraunces-OFL.txt`).

- `src/screens/`: Bildschirme (Start, Ergebnis, Verlauf/Sicherung/Info) und je einer pro Spielart: `SearchGame` (Anfangsbuchstabe, Wortanfang), `TongueGame`, `ChainGame`. Svelte 5
- `src/components/GameShell.svelte`: gemeinsamer Rahmen aller Spiele (Statuszeile, Zeitbalken, Hinweis, Rückmeldung, Eingabe). Alles, was beim Tippen sichtbar sein muss, gehört in den oberen Block.
- `src/lib/clock.svelte.ts`: Countdown einer Runde
- `src/lib/sky.svelte.ts`: wie hell der Himmel ist (Wachheitsgrad, Punkte der Runde)
- `src/lib/theme.ts`: Tag oder Nacht (Wahl unter „Verlauf, Sicherung & Info“, sonst wie das Gerät)
- `src/lib/daily.ts`, `src/screens/DailyGame.svelte`: das Tagesrätsel
- `src/lib/review.ts`: verpasste Rätselwörter nach 1, 3 und 7 Tagen wieder
- `src/lib/difficulty.ts`: Anteil seltener Wörter in der Zungenspitze nach der Trefferquote
- `src/lib/talk.ts`: Gesprächsimpulse der Wortkette für Kinder
- `src/screens/About.svelte`: „Was steckt dahinter?“ mit Quellen
- `src/components/ModeIcon.svelte`: Symbole der Spiele auf dem Startbildschirm
- `src/lib/puzzles.ts`: Logik von Zungenspitze und Wortkette
- `src/lib/dictionary.ts`: Wörterbuch laden (pro Anfangsbuchstabe), Wörter prüfen, Komposita zerlegen, Vorschläge
- `src/lib/modes.ts`: Spielmodi (Titel, Beschreibung) und Punkte
- `src/lib/storage.ts`: Verlauf und Einstellungen in `localStorage`, Export/Import als JSON
- **Laden:** Ein Spiel lädt nur die Wortdatei, die es braucht. Danach holt `warmCache()` im Hintergrund alle Wortdateien und Bedeutungen für den Offline-Betrieb; sobald ein Spiel eine Datei anfordert, hält es an und macht danach weiter, damit es auf langsamem Netz nicht mit dem Spiel um die Bandbreite konkurriert. Gemessen bei „Slow 4G“ (1,6 Mbit/s, 150 ms) und vierfach gebremster CPU: erstes Rätsel der Zungenspitze nach 1–2,5 s, Wortkette 1–3 s (vorher 3–11 s bzw. 25–30 s).
- `src/sw.js`: Service Worker. `vite.config.ts` setzt beim Build die Liste der App-Dateien ein; kein PWA-Plugin nötig.
- `public/words/*.json`: Wortlisten und Bedeutungen (`*.meanings.json`), erzeugt von `tools/build_words.py`

### Version

Die Version steht in `package.json` und folgt dem Kalender: `JAHR.MONAT.N`, z. B. `2026.12.1` für die erste Änderung im Dezember 2026, `2026.12.2` für die nächste, `2027.1.1` für die erste im Januar. Angehoben wird zu Beginn jeder Änderung, wenn der Arbeitsstand noch dem letzten Commit entspricht:

```sh
npm version 2026.12.2 --no-git-tag-version
```

Die App zeigt die Version unter „Verlauf, Sicherung & Info“ zusammen mit dem Commit, aus dem sie gebaut wurde (mit „+“, wenn es dazu noch ungespeicherte Änderungen gab).

## Tests

`src/lib/puzzles.test.ts` (Vitest) prüft die Spiellogik gegen die echten Wortlisten: welche Wörter eine Wortkette fortsetzen und womit es weitergeht (z. B. Sprache → Sprachtest → Test, Sprache → Sprachenvielfalt → Vielfalt, Buch → Bücherregal → Regal), was Zungenspitze als Lösung akzeptiert und dass die App nie Wörter der Sperrliste vorschlägt. Neue Grenzfälle am besten dort als Beispiel ergänzen.

`tests/a11y.spec.ts` prüft jeden Bildschirm bei Tag und Nacht mit [axe-core](https://github.com/dequelabs/axe-core) gegen WCAG 2.1 A und AA (Kontraste, Beschriftungen, Struktur).

`tests/start.spec.ts` lädt die Wortdateien künstlich langsam (ohne Service Worker, denn dessen Anfragen sieht `page.route` nicht) und prüft, dass die Zeit einer Runde erst läuft, wenn das Startwort zu sehen ist: Wer vorher auf „Los geht’s“ tippt, sieht „Einen Moment …“, und ein schon getipptes Wort bleibt im Eingabefeld stehen. Dasselbe gilt mitten in der Runde: Bei „Neuer Anfang“ hält die Uhr an (`RoundClock.pause()`), bis das neue Startwort auf dem Bildschirm steht, und läuft dann mit der übrigen Zeit weiter.

`tests/keyboard.spec.ts` stellt sicher, dass die Bildschirmtastatur während einer Runde nie verdeckt, was man beim Tippen braucht: Buchstabe bzw. Wortanfang, Restzeit, Punktzahl, Rückmeldung zum letzten Wort und das Eingabefeld. Geprüft werden alle Spielarten auf vier Handygrößen, je mit einer Tastatur, die die Seite überlagert (wie unter iOS) und die den sichtbaren Bereich verkleinert (wie unter Android). Lokal nutzt Playwright das installierte Google Chrome, in der CI den mitgelieferten Chromium. Schlägt ein Test fehl, wird nicht deployt.

## Wortlisten

`public/words/` steht nicht in git. Die Dateien (etwa 25 MB, komprimiert 5 MB) werden aus drei Quellen erzeugt: `npm run build` macht das jedes Mal, `npm run dev` nur, wenn sie fehlen. Von Hand geht es mit `npm run words`. Nötig ist dafür nur Python 3 ohne weitere Pakete. Die Quellen werden einmalig nach `tools/.cache/` geladen. Sie sind im Skript auf feste Commits gepinnt und per SHA-256 geprüft, deshalb ergibt jeder Build dieselben Wortdateien. Für ein Update der Quellen ändert man Commit und Prüfsumme in `tools/build_words.py`.

- Gültige Wörter und Schreibung: [enz/german-wordlist](https://github.com/enz/german-wordlist), CC0 – ergänzt um alle deutschen Substantive aus dem Wiktionary mit ihren Formen (siehe unten)
- Häufigkeiten: [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (de_full 2018, OpenSubtitles), CC BY-SA 4.0
- Aufbau der Wörter: [Deutsches Wiktionary](https://de.wiktionary.org/), jeweils der neueste fertige Dump, CC BY-SA 4.0

**Wiktionary-Substantive:** Der Wortliste fehlen viele geläufige Komposita, etwa Rabattaktion, Sonntagsspaziergang oder Glücksschwein. Deshalb nimmt der Build jedes deutsche Substantiv mit eigenem Wiktionary-Eintrag samt seinen Formen auf, insgesamt rund 137.000 Wörter. Außen vor bleiben:
- veraltete Schreibungen (Fluß, Schiffahrt): Sie haben im Wiktionary keinen eigenen Substantiv-Abschnitt;
- Wörter, die dort auch als Name oder Ort geführt werden (Aachen, Anna als Münze, Tommy als Soldat), weil die Untertitel den Namen zählen und das Wort sonst geläufig wirkte.

Ein Substantiv, das die Liste nur kleingeschrieben kennt, ersetzt die kleine Schreibung nur, wenn Komposita darauf enden (Buch|schließe → Schließe). „werden“, „klicken“ oder „der Gebildete“ bleiben, wie sie sind.

Die Häufigkeit aus den Untertiteln übernimmt ein neues Wort nur, wenn es sichtlich ein deutsches Kompositum ist: laut Wiktionary (Apfel|kuchen) oder nach seinen Teilen (Riesen|fehler). Sonst stammt die Zahl meist von einem gleich geschriebenen englischen Wort oder Namen (Over, Prison, Lloyd). Solche Wörter zählen beim Tippen, werden aber nicht vorgeschlagen.

**Sperrliste:** Wörter aus `tools/blocklist.txt` (vulgär, beleidigend, diskriminierend, NS-Vokabular, englische Ausreißer aus den Untertiteln) zeigt die App nie von sich aus, also nicht als Rätselwort, als Kettenanfang oder unter „Wieder wach?“. Tippt man sie selbst ein, zählen sie trotzdem, denn es sind echte Wörter. Ein Eintrag mit `*` am Ende sperrt alle Wörter, die so beginnen (`arsch*` sperrt „Arschloch“, aber nicht „Barsch“). Nach einer Änderung `npm run words` ausführen.

**Daten für die Wortkette:** Das Skript legt in jede Wortdatei zusätzlich:
- den Aufbau der Wörter laut Wiktionary-Abschnitt „Herkunft“ (Feld `m`): Komposita mit Bestimmungs- und Grundwort („haustür“: `Haus|Tür`) und Ableitungen mit ihrer Basis („handwerker“: `<Handwerk`), dazu Wörter, die nur wie Komposita aussehen (Feld `e`): Lehnwörter (Plantage, Automat), Ortsnamen (Mailand, Thailand) und einfache Wörter. Als einfaches Wort erkennt das Skript ein Substantiv, dessen Aufbau die Herkunft nicht beschreibt, an der Aussprache: Komposita tragen einen Nebenakzent auf dem Grundwort (Haustür ˈhaʊ̯sˌtyːɐ̯, bei 98 % der Wiktionary-Komposita vermerkt), einfache Wörter nicht (Polster ˈpɔlstɐ, Mustang ˈmʊstaŋ). Weil der Nebenakzent manchmal fehlt, bleibt ein Wort ohne ihn ein Kompositum, wenn es sich in ein Wort und ein übliches Grundwort oder einen Verbstamm zerlegen lässt (Raum|station, Haus|halt von „halten“). Substantivierte Verben gelten nur als zerlegbar, wenn sie auf ein Verb enden (Rad|fahren, aber nicht Mut|maßen). Ableitungen auf -er von einem Wort mit eigenem Eintrag gehen auf dieses zurück (Mailänder von Mailand, nicht Mai + Länder), ebenso weibliche Formen auf -in (Anwältin von Anwalt, Kollegin von Kollege); Endungen, die auch Substantive sind (-schaft, -ei, -tum), sind nie Grundwort (Wissenschaft, Bäckerei). Als Lehnwort gilt auch ein Wort, dessen Herkunft zuerst eine Fremdsprache nennt und dort ein ähnlich klingendes Ausgangswort (Mustang: „vom neuenglischen mustang“, Muskat: „über altfranzösisch muscate“); „althochdeutsch brōt“ macht Brot nicht zum Lehnwort. Wörter ohne eigene Herkunftsangabe bekommen ihren Aufbau aus den „Wortbildungen“ anderer Einträge, sofern ihr letzter Teil ein übliches Grundwort ist (Mussehe steht unter „Muss“: Muss + Ehe, nicht Mus + Sehe). Hinzu kommen die Flexionsformen dieser Wörter (Feld `l`: „feuerwehrmännern“ → „feuerwehrmann“). `tools/wiktionary.py` liest dafür einmal den Wiktionary-Dump (rund 270 MB, etwa eine Minute) und legt das Ergebnis in `tools/.cache/` ab; spätere Builds brauchen nur noch Sekunden,
- Zusammensetzungen aus den Untertiteln, die mindestens zweimal vorkommen und sich in bekannte Wörter zerlegen lassen (Feld `a`). Endet ein solches Wort auf ein kurzes Substantiv, muss das mindestens drei Wiktionary-Komposita beenden: Namen und zusammengezogene Wörter enden auf Beliebiges (Mus|set, Mus|grave, Muss|jetzt), echte Komposita auf Grundwörter wie Fisch oder Suppe. Vorgeschlagen werden davon nur die, die Wiktionary kennt (Feld `v`: Putzerfisch),
- die kurzen Grundwörter, die mindestens drei Wiktionary-Komposita beenden oder ein Verbstamm sind (Feld `g`: Topf, Fisch, Halt). Ein Wort, dessen Aufbau Wiktionary nicht beschreibt, geht nur mit einem solchen oder einem längeren Substantiv weiter: Mus|topf ja, Mus|tang oder Pol|ster nicht,
- welche Substantive Wiktionary nicht als eigenen Eintrag kennt (Feld `x`: Namen wie Pollack, Flexionsformen wie Bankkonten); sie zählen beim Tippen, werden aber nicht vorgeschlagen,
- für jedes Bestimmungswort, wie oft welches Fugenelement folgt (Feld `f`, z. B. Kind: -er 336-mal).
- welche seltenen Wörter noch im Gebrauch sind (Feld `s`: mindestens zweimal in den Untertiteln) und welche Wiktionary als selten, veraltet oder regional kennzeichnet (Feld `r`); beides nur für Vorschläge.

Der Wiktionary-Dump wird nur beim Build geladen (lokal und in der CI), nie auf den Geräten der Spielenden: Die bekommen nur die fertigen Wortdateien. Das Skript nimmt automatisch den neuesten fertigen Dump von [dumps.wikimedia.org/dewiktionary](https://dumps.wikimedia.org/dewiktionary/) (Wikimedia erstellt zweimal im Monat einen) und prüft ihn gegen die SHA-1-Summe, die Wikimedia dazu veröffentlicht. Ältere Dumps im Cache werden danach gelöscht. Ist Wikimedia nicht erreichbar, nimmt es den Dump aus dem Cache. Mit `WIKTIONARY_DUMP=20261201 npm run words` lässt sich ein bestimmter Dump festhalten. Anders als bei den beiden anderen Quellen können sich die Wortdateien dadurch von Monat zu Monat leicht ändern.

Die erzeugten Dateien in `public/words/` stehen deshalb unter CC BY-SA 4.0. Die Quellenangabe steht auch in der App unter „Verlauf, Sicherung & Info“.

## Veröffentlichen (kostenlos)

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` und veröffentlicht auf GitHub Pages. Einmalig im Repository unter Settings → Pages als Quelle „GitHub Actions“ wählen. Die App liegt dann unter `https://<user>.github.io/wordwake/`. Alle Pfade sind relativ, ein Unterpfad ist also kein Problem.

### Meldungen empfangen

Wohin Meldungen gehen, legt die Repository-Variable `FEEDBACK_URL` fest (Settings → Secrets and variables → Actions → Variables). Sie ist eine URL, in der `{text}` durch die Meldungen ersetzt wird. Ohne sie öffnet „Teilen“ das Teilen-Menü des Telefons (Mail, Messenger …), und die Spielenden müssen selbst wissen, an wen.

Empfohlen ist ein Google-Formular: kostenlos, ohne Konto für die Spielenden, und keine E-Mail-Adresse im öffentlichen Code.
1. Unter [forms.google.com](https://forms.google.com) ein Formular mit einer Frage vom Typ „Absatz“ anlegen.
2. Im Menü ⋮ → „Vorausgefüllten Link abrufen“ in das Feld z. B. `XYZ` eintragen und den Link kopieren.
3. Im Link `XYZ` durch `{text}` ersetzen, also etwa `https://docs.google.com/forms/d/e/…/viewform?usp=pp_url&entry.123456789={text}`, und das als `FEEDBACK_URL` speichern.

Die Antworten landen in der Formular-Übersicht oder, auf Wunsch, in einer Tabelle. Ein `mailto:`-Link (`mailto:adresse@example.org?subject=Wordwake&body={text}`) geht auch, macht die Adresse aber für alle sichtbar. Lokal setzt man die Variable als `VITE_FEEDBACK_URL` in `.env.local`.
