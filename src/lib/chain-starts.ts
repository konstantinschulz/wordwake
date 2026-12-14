// Good starts for the word chain, by letter: everyday simple nouns many words
// begin with (see chainCandidates in puzzles.ts). Computed by
// `npm run chain-starts`, checked by chain-starts.test.ts.

export const CHAIN_STARTS: Record<string, string[]> = {
  a: ["Abend","Abschied","Affe","Alarm","Alkohol","Anfang","Angel","Angriff","Angst","Anklage","Anwalt","Apfel","Arbeit","Arzt","Atem","Auge","Auto"],
  b: ["Baby","Bahn","Ball","Band","Bank","Bauch","Baum","Benzin","Berg","Beruf","Bett","Beweis","Bier","Bild","Blau","Blick","Blitz","Blume","Blut","Bombe","Boot","Bord","Brand","Braut","Brief","Brot","Brust","Buch","Bühne","Büro"],
  d: ["Dach","Dame","Deck","Dicke","Dieb","Dienst","Dorf","Dreck","Dreh","Drei","Druck"],
  e: ["Ehre","Empfang","Energie","Erbe","Erde","Erfolg","Erste","Esse","Extra"],
  f: ["Fall","Familie","Fang","Farbe","Faust","Feier","Feld","Fenster","Ferien","Fest","Fett","Feuer","Film","Finger","Fisch","Flasche","Fleisch","Fliege","Flucht","Flug","Fluss","Fort","Foto","Frage","Frau","Freiheit","Fremde","Front","Früh","Frühling","Funk","Führer","Führung"],
  g: ["Garten","Gast","Geburt","Gedanke","Gefühl","Gehirn","Geist","Geld","Gemeinde","Gemüse","General","Gepäck","Gericht","Gesang","Geschäft","Gesetz","Gesicht","Gespräch","Gewalt","Gewehr","Gewicht","Gewinn","Gift","Gitarre","Glas","Glocke","Glück","Gnade","Gold","Golf","Gott","Grab","Grenze","Große","Grund"],
  h: ["Haar","Hafen","Hals","Hand","Handel","Handy","Haut","Heil","Heim","Heimat","Herr","Herz","Hexe","Hilfe","Himmel","Hirn","Hitze","Hoch","Holz","Hose","Hotel","Hund","Hunger","Höhe","Hölle"],
  i: ["Irre"],
  k: ["Kamera","Kampf","Kasse","Kauf","Keller","Kette","Kind","Kino","Kirche","Klage","Klappe","Klasse","Kleid","Knall","Knie","Knochen","Koch","Kommando","Kontakt","Konto","Konzert","Kopf","Kraft","Krebs","Kredit","Kreuz","Krieg","Kugel","Kultur","Kunde","Kunst","König","Küche"],
  l: ["Labor","Lade","Lager","Land","Last","Lauf","Laut","Leben","Leber","Leib","Lese","Licht","Liebe","Liebling","Liege","Luft","Lust"],
  m: ["Macht","Magen","Marine","Markt","Mars","Marsch","Maschine","Maul","Meer","Meinung","Meister","Mensch","Messer","Milch","Militär","Miss","Mist","Mittel","Monat","Mond","Moral","Mord","Morgen","Motor","Mund","Musik","Mutter","Mädchen","Möbel","Müll"],
  n: ["Nacht","Nadel","Nahrung","Name","Nase","Natur","Netz","Nichte","Normal","Nummer","Nähe"],
  o: ["Offizier","Opfer"],
  p: ["Park","Partei","Personal","Pferd","Pflicht","Pizza","Platz","Polizei","Post","Preis","Presse","Probe","Profi","Puppe"],
  r: ["Rache","Radio","Rakete","Ratte","Rauch","Raum","Recht","Rede","Regen","Reich","Rein","Reis","Rettung","Ring","Rock","Rolle","Rose","Rund"],
  s: ["Salat","Salz","Sand","Schatten","Schatz","Schau","Schiff","Schild","Schlacht","Schlaf","Schlag","Schlange","Schluss","Schmerz","Schnaps","Schnee","Schnitt","Schock","Schuh","Schuld","Schuss","Schutz","Schwanz","Schwarz","Schwein","Schwert","Schädel","Seele","Seil","Seite","Selbst","Sicht","Sitz","Sommer","Sonne","Spaß","Spiel","Sport","Sprache","Staat","Stadt","Stahl","Stand","Start","Staub","Stein","Stelle","Steuer","Stich","Stimme","Stock","Stoff","Strand","Straße","Streit","Strom","Stunde","Sturm","Super"],
  t: ["Tanz","Tasche","Taxi","Team","Test","Teufel","Theater","Thron","Tief","Tier","Tisch","Titel","Toilette","Tote","Training","Trauer","Traum","Treppe","Treue"],
  u: ["Unfall","Unglück","Unter","Urlaub","Urteil"],
  v: ["Vater","Verkauf","Verkehr","Versuch","Vertrag","Video","Vieh","Vogel","Volk"],
  w: ["Waffe","Wagen","Wahl","Wald","Wand","Wart","Wasser","Weib","Wein","Weit","Weiß","Welt","Werk","Wert","West","Wette","Wetter","Wild","Wind","Winter","Woche","Wohl","Wohnung","Wolf","Wort","Wunder","Wunsch","Wäsche"],
  z: ["Zahn","Zauber","Zeichen","Zeit","Zeitung","Zelle","Ziel","Zimmer","Zirkus","Zunge","Zwang","Zwei"],
};
