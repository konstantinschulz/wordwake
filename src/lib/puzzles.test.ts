import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { feminineOf, fileLetter, find, loadLetter, lookup, structure, suggestions } from './dictionary';
import {
  chainSuggestions,
  checkChainStep,
  genderedSuggestion,
  checkKidsStep,
  checkTongueGuess,
  continuesWell,
  isMasculinePerson,
  newChainStart,
  newKidsStart,
  newThemePuzzle,
  newTonguePuzzle,
  checkDailyGuess,
} from './puzzles';
import { inventedPraise, kidsLevel, KIDS_LEVELS } from './rewards';
import { isMaleRole, KIDS_STARTS, ROLE_WORDS, THEMES } from './themes';

beforeAll(() => {
  // The app fetches ./words/<letter>.json; here they come straight from disk.
  vi.stubGlobal('fetch', async (url: string) => {
    const file = new URL(`../../public/words/${url.split('/').pop()}`, import.meta.url);
    return new Response(await readFile(file));
  });
});

describe('Wortkette', () => {
  it.each([
    // [previous link, word, next link]
    ['Haus', 'Haustür', 'Tür'],
    ['Tür', 'Türklinke', 'Klinke'],
    ['Klinke', 'Klinkenputzer', 'Putzer'], // linking element -n-
    ['Haus', 'Hausaufgabe', 'Aufgabe'], // not Auf + Gabe
    ['Sonne', 'Sonnenschein', 'Schein'],
    ['Wasser', 'Wasserflasche', 'Flasche'],
    ['Sprache', 'Sprachenvielfalt', 'Vielfalt'], // not Viel + falt
    // The previous link loses its final -e: Sprach|test, Schul|bus, Hilf|s|mittel.
    ['Sprache', 'Sprachtest', 'Test'],
    ['Schule', 'Schulbus', 'Bus'],
    ['Kirche', 'Kirchturm', 'Turm'],
    ['Erde', 'Erdbeben', 'Beben'],
    ['Hilfe', 'Hilfsmittel', 'Mittel'],
    // Plural with umlaut: Bücher|regal, Hände|druck, Gäste|zimmer.
    ['Buch', 'Bücherregal', 'Regal'],
    ['Hand', 'Händedruck', 'Druck'],
    ['Gast', 'Gästezimmer', 'Zimmer'],
    // Compounds the dictionary does not know, but the subtitle corpus does.
    ['Putzer', 'Putzerfisch', 'Fisch'],
    ['Socken', 'Sockenschublade', 'Schublade'],
    // Several readings: Geist|er|haus, not Geist|erhaus (from the verb "erhausen").
    ['Geist', 'Geisterhaus', 'Haus'],
    ['Kind', 'Kinderarzt', 'Arzt'],
    ['Tag', 'Tageszeitung', 'Zeitung'],
    // The usual linking element decides between readings.
    ['Kind', 'Kinderstube', 'Stube'], // not Kind + Ers + Tube
    ['Zeit', 'Zeitstempel', 'Stempel'], // not Zeit|s|tempel
    ['Arbeit', 'Arbeitsamt', 'Amt'], // not Arbeit + Samt
    // The next link is a noun in its base form, and not a rare fragment.
    ['Hand', 'Handgelenks', 'Gelenk'],
    ['Buch', 'Buchhaltern', 'Halter'],
    ['Geist', 'Geisteswissenschaften', 'Wissenschaft'],
    ['Kind', 'Kinderabteilung', 'Abteilung'], // not Abt + Eilung
    ['Feuer', 'Feuerlöscher', 'Löscher'],
    ['Haus', 'Hausregeln', 'Regel'],
    ['Wasser', 'Wasserhaus', 'Haus'], // not "Hau"
    ['Tür', 'Türsteher', 'Steher'], // -er makes a noun of its own
    ['Baum', 'Baumblüte', 'Blüte'], // not "Blut"
    // A noun of its own is not cut down to a shorter word.
    ['Haus', 'Hausmann', 'Mann'], // not "Man"
    ['Buch', 'Buchladen', 'Laden'], // not "Lade"
    ['Zeit', 'Zeitreise', 'Reise'], // not "Reis"
    ['Haus', 'Hausmarke', 'Marke'], // not "Mark"
    ['Tag', 'Tagesdecke', 'Decke'], // not "Deck"
    ['Arbeit', 'Arbeitsessen', 'Essen'], // not "Esse"
    ['Wasser', 'Wassergraben', 'Graben'], // not "Grab"
    ['Hand', 'Handhabe', 'Habe'], // not "Hab"
    ['Tür', 'Türspion', 'Spion'], // not Türs + Pion
    ['Stadt', 'Stadträte', 'Rat'], // umlaut plural
    ['Kind', 'Kinderbücher', 'Buch'],
    ['Haus', 'Hauseigentümer', 'Eigentümer'], // not "Eigentum"
    ['Tag', 'Tagesstätte', 'Stätte'], // not "Statt"
    // Word structure from Wiktionary.
    ['Haus', 'Hausfriedensbruch', 'Bruch'], // Hausfrieden + s + Bruch
    ['Haus', 'Haushaltsgeld', 'Geld'], // Haushalt + s + Geld
    ['Arbeit', 'Arbeitslosengeld', 'Geld'], // Arbeitsloser + Geld, arbeitslos = Arbeit + s + los
    ['Arbeit', 'Arbeitslosenversicherung', 'Versicherung'],
    ['Haustür', 'Haustürschlüssel', 'Schlüssel'],
    ['Spiel', 'Spielplatz', 'Platz'], // from "spielen"
    ['Feuer', 'Feuerwehrleute', 'Leute'], // base form Feuerwehrmann, but typed "-leute"
    ['Feuer', 'Feuerwehrmännern', 'Mann'],
    ['Hand', 'Handwerker', 'Werk'], // derived from Handwerk
    ['Haus', 'Hausbesitzerin', 'Besitzerin'], // derived from Hausbesitzer; goes on in the form typed
    ['Mus', 'Mustopf', 'Topf'], // not in Wiktionary; Topf ends many compounds
    ['Bad', 'Badezimmer', 'Zimmer'], // from "baden"
    ['Rad', 'Radfahren', 'Fahren'], // ends in the verb "fahren"
    ['Haus', 'Haushalt', 'Halt'], // no secondary stress, but Haus + halten
  ])('%s → %s → %s', async (link, word, next) => {
    expect(await checkChainStep(word, link)).toMatchObject({ ok: true, word, next });
  });

  it.each([
    // [previous link, word, reason]
    ['Putzer', 'Putzeimer', 'start'], // the link must be a whole part: Putz|eimer
    ['Haus', 'Baum', 'start'],
    // Not a noun: derivations, adjectives, verbs.
    ['Plan', 'planvoll', 'noun'],
    ['Haus', 'haushoch', 'noun'],
    ['Kind', 'kindisch', 'noun'],
    ['Geist', 'geistesgestört', 'noun'],
    ['Sprache', 'Sprach', 'noun'], // "sprach" is a verb form
    // Made up: splits into words, but neither in the dictionary nor in the corpus.
    ['Plan', 'Planstatt', 'unknown'],
    ['Putzer', 'Putzerleichterung', 'unknown'],
    ['Haus', 'Hauskatzenfutter', 'unknown'],
    ['Tür', 'Türkei', 'unknown'], // a name; the dictionary has none
    ['Klinke', 'Klinkhammer', 'unknown'], // a surname from the subtitles, no compound
    // Known nouns that are no compound with the link.
    ['Tür', 'Türke', 'compound'],
    ['Tür', 'Türen', 'compound'],
    ['Hand', 'Händler', 'compound'], // umlaut only with a plural ending
    ['Kind', 'Kindlein', 'compound'], // -lein is a suffix
    // Endings and fragments, not parts of a compound.
    ['Geist', 'Geistern', 'compound'], // Geister + n, not Geist + Ern
    ['Kind', 'Kindern', 'compound'],
    ['Tür', 'Türken', 'compound'], // not Tür + Ken
    ['Auto', 'Autoren', 'compound'], // not Auto + Ren
    ['Auto', 'Automaten', 'compound'], // Automat + en, not Auto + Mate
    ['Plan', 'Planken', 'compound'],
    ['Liebe', 'Liebelei', 'compound'], // not Liebe + Lei
    ['Arbeit', 'Arbeitslosigkeit', 'compound'], // arbeitslos + igkeit
    ['Arbeit', 'Arbeitslose', 'compound'], // arbeitslos + e
    // Word structure from Wiktionary.
    ['Plan', 'Plantage', 'compound'], // a French loanword, not Plan + Tage
    ['Hand', 'Handy', 'compound'], // an English loanword
    ['Buch', 'Buchenwald', 'compound'], // Buche + n + Wald
    ['Plan', 'Planwagen', 'compound'], // Plane + Wagen
    ['Klinke', 'Klinkerweg', 'compound'], // Klinker + Weg
    ['Arbeit', 'Arbeiterbewegung', 'compound'], // Arbeiter + Bewegung
    ['Zeit', 'Zeitungsartikel', 'compound'], // Zeitung + s + Artikel
    ['Hand', 'Handelsschiff', 'compound'], // Handel + s + Schiff
    ['Arbeit', 'Arbeiterschaft', 'compound'], // derived from Arbeiter
    ['Arbeit', 'Arbeitsloser', 'compound'], // from the adjective arbeitslos
    ['Kind', 'Kindheitserinnerung', 'compound'], // Kindheit + s + Erinnerung, Kindheit = Kind + heit
    // Loanwords Wiktionary names by their source alone: "vom neuenglischen mustang".
    ['Mus', 'Mustang', 'compound'],
    ['Mus', 'Muskatnuss', 'compound'], // Muskat + Nuss; Muskat is no Mus + Kat
    ['Mus', 'Mussehe', 'compound'], // listed under "Muss" in Wiktionary
    ['Mus', 'Mussheirat', 'compound'], // Muss is a noun of its own, Mus|s a rare reading
    ['Mus', 'Museumsdach', 'compound'],
    ['Mai', 'Maiskolbenpfeife', 'compound'], // Mais, not the genitive of Mai
    ['Mal', 'Malerarbeiten', 'compound'], // Maler + Arbeit, though Mal|er is usual
    ['Topf', 'Töpferwaren', 'compound'], // Töpfer is no plural of Topf
    ['Ball', 'Ballermann', 'compound'], // from "ballern"
    ['Hut', 'Hütehund', 'compound'], // from "hüten"
    ['Pol', 'Polster', 'compound'], // a simple word: no secondary stress (ˈpɔlstɐ)
    ['Mai', 'Mailänder', 'compound'], // from Mailand, a place name
    ['Mut', 'Mutmaßen', 'compound'], // from mutmaßen; "maßen" is no verb
    ['Wissen', 'Wissenschaft', 'compound'], // -schaft is a suffix
    ['Grün', 'Gründungsurkunde', 'compound'], // Gründung from gründen, no Grün + "den"
    ['Grün', 'Gründungsmitglied', 'compound'],
    // Names and words run together in the subtitles: what ends them ends no compounds.
    ['Mus', 'Musset', 'unknown'],
    ['Mus', 'Musante', 'unknown'],
    ['Mus', 'Musgrave', 'unknown'],
  ])('%s → %s wird abgelehnt (%s)', async (link, word, reason) => {
    expect(await checkChainStep(word, link)).toEqual({ ok: false, reason });
  });

  it('schlägt nach der Runde Fortsetzungen vor', async () => {
    const list = (await chainSuggestions('Tür', new Set(['türklinke']))).map((e) => e.word);
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(list).not.toContain('Türklinke'); // already in the chain
    for (const word of list) {
      expect(await checkChainStep(word, 'Tür')).toMatchObject({ ok: true });
    }
    // Only base forms, and nothing the chain would reject (Türke, Türen).
    expect(list.filter((w) => /^Tür(ke|en)$|(klinken|griffe|rahmens|schwellen)$/.test(w))).toEqual([]);
  });

  it('schlägt nur Grundformen vor, die Wiktionary kennt', async () => {
    const words = async (link: string) => (await chainSuggestions(link, new Set(), 12)).map((e) => e.word);
    // Not names (Pollack, Rumpole), inflected forms (Bankkonten) or words from the subtitles
    // Wiktionary does not know (Wareheim, Ringtone).
    expect(await words('Pol')).not.toContain('Pollack');
    expect(await words('Rum')).not.toContain('Rumpole');
    expect(await words('Bank')).not.toContain('Bankkonten');
    expect(await words('Ball')).not.toContain('Ballsäle');
    expect(await words('Ware')).not.toContain('Wareheim');
    expect(await words('Ring')).not.toContain('Ringtone');
    // From the subtitles, but in Wiktionary.
    expect(await words('Putzer')).toContain('Putzerfisch');
  });

  it('geht nach einer weiblichen Form mit ihr weiter', async () => {
    expect(await checkChainStep('Musiklehrerin', 'Musik')).toMatchObject({ ok: true, next: 'Lehrerin' });
    // Compounds start with the base form: Anwältin -> Anwaltskanzlei.
    expect(await checkChainStep('Anwaltskanzlei', 'Anwältin')).toMatchObject({ ok: true, next: 'Kanzlei' });
    expect(await checkChainStep('Lehrerzimmer', 'Lehrerin')).toMatchObject({ ok: true, next: 'Zimmer' });
    expect((await chainSuggestions('Anwältin', new Set())).length).toBeGreaterThan(0);
  });

  it('schlägt die weibliche und männliche Form als ein Wort vor', async () => {
    // Both count when typed.
    expect(await checkChainStep('Staatsanwältin', 'Staat')).toMatchObject({ ok: true, next: 'Anwältin' });
    expect(await checkChainStep('Staatsanwalt', 'Staat')).toMatchObject({ ok: true, next: 'Anwalt' });
    // One suggestion with both forms, the feminine one first.
    const list = await chainSuggestions('Staat', new Set(), 12);
    expect(list.map((e) => e.word)).not.toContain('Staatsanwalt');
    expect(list.find((e) => e.word === 'Staatsanwältin')?.variants).toEqual(['Staatsanwalt']);
    // Either form in the chain already: neither is suggested.
    for (const used of ['staatsanwalt', 'staatsanwältin']) {
      const words = (await chainSuggestions('Staat', new Set([used]), 12)).flatMap((e) => [e.word, ...(e.variants ?? [])]);
      expect(words, used).not.toContain('Staatsanwalt');
      expect(words, used).not.toContain('Staatsanwältin');
    }
  });

  it('zerlegt Wörter nicht, die keine Komposita sind', async () => {
    // Loanwords, place names, simple words without secondary stress, and
    // nominalised verbs that end in no verb.
    for (const word of ['mustang', 'polster', 'muschi', 'muskat', 'mutmaßen', 'wissenschaft']) {
      expect((await structure(word))?.kind, word).toBe('simple');
    }
    // Compounds stay compounds, also without secondary stress in Wiktionary.
    for (const word of ['raumstation', 'haustür', 'nussknacker']) {
      expect((await structure(word))?.kind, word).toBe('compound');
    }
  });

  it('kennt keine Nachnamen und Vornamen', async () => {
    for (const name of ['Merkel', 'Klinkhammer', 'Feldmann', 'Pablo']) {
      expect(await lookup(name), name).toEqual({ status: 'unknown' });
    }
    // Words that are also names stay: der Hausmann, der Wagner (Wagenbauer).
    for (const word of ['Hausmann', 'Wagner', 'lang', 'Deutschland']) {
      expect((await lookup(word)).status, word).toBe('word');
    }
  });

  it('schlägt keine Wörter vor, die kaum jemand kennt', async () => {
    // "Mauermann" (selten: Maurer) is a valid move, but no good suggestion.
    expect(await checkChainStep('Mauermann', 'Mauer')).toMatchObject({ ok: true });
    const mauer = (await chainSuggestions('Mauer', new Set())).map((e) => e.word);
    expect(mauer.length).toBeGreaterThanOrEqual(3);
    expect(mauer).not.toContain('Mauermann');
    // Rare, but still in use: in the subtitles several times.
    expect((await chainSuggestions('Klinke', new Set())).map((e) => e.word)).toContain('Klinkenputzer');
  });

  it('nimmt seltenere Grundwörter direkt nach dem Glied an', async () => {
    expect(await checkChainStep('Dorfanger', 'Dorf')).toMatchObject({ ok: true, next: 'Anger' });
    // Only the plural is in the subtitles; the singular counts as well.
    expect(await checkChainStep('Schimmelsporen', 'Schimmel')).toMatchObject({ ok: true });
    expect(await checkChainStep('Schimmelspore', 'Schimmel')).toMatchObject({ ok: true, next: 'Spore' });
  });

  it('nimmt Komposita mit dem Verbstamm an, der wie das Glied ohne -e lautet', async () => {
    // Deckmantel is formed from decken, like Deckfarbe; Deck- is also Decke without -e.
    expect(await checkChainStep('Deckmantel', 'Decke')).toMatchObject({ ok: true, next: 'Mantel' });
    expect(await checkChainStep('Deckfarbe', 'Decke')).toMatchObject({ ok: true, next: 'Farbe' });
  });

  it('schlägt keine Wörter derselben Wurzel vor', async () => {
    const after = (await chainSuggestions('Gedanke', new Set(['gedankenleser']), 20)).map((e) => e.word);
    expect(after.length).toBeGreaterThanOrEqual(6);
    expect(after).not.toContain('Gedankenlesen');
    for (const link of ['Farbe', 'Gedanke', 'Haus', 'Zeit']) {
      const words = (await chainSuggestions(link, new Set(), 20)).map((e) => e.word.toLowerCase());
      const roots = words.map((w) => w.replace(/(ung|er|en|e|n)$/, ''));
      expect(new Set(roots).size, words.join(', ')).toBe(words.length);
      expect(words.includes('farbfernsehen') && words.includes('farbfernseher')).toBe(false);
    }
  });

  it('nimmt Komposita an, die nur das Wiktionary kennt', async () => {
    expect(await checkChainStep('Rabattaktion', 'Rabatt')).toMatchObject({ ok: true, next: 'Aktion' });
  });

  it('zählt bestätigte eigene Wörter', async () => {
    const own = { hauskatzenfutter: 'Hauskatzenfutter', planstatt: 'Planstatt' };
    expect(await checkChainStep('Hauskatzenfutter', 'Haus', own)).toMatchObject({
      ok: true,
      next: 'Futter',
      source: 'manual',
    });
    expect(await checkChainStep('planstatt', 'Plan', own)).toMatchObject({ ok: true, word: 'Planstatt', next: 'Statt' });
  });

  // The general rule behind the examples above: whatever the player types,
  // the chain only ever continues with a real noun from the dictionary.
  it('geht immer mit einem Substantiv aus dem Wörterbuch weiter', async () => {
    let checked = 0;
    for (const start of ['Geist', 'Haus', 'Hand', 'Sprache', 'Wasser', 'Kind', 'Buch', 'Schule', 'Tür', 'Zeit']) {
      const lower = start.toLowerCase();
      const { entries } = await loadLetter(lower[0]);
      const words = entries.filter((e) => e.word.toLowerCase().startsWith(lower)).slice(0, 400);
      for (const { word } of words) {
        const step = await checkChainStep(word, start);
        if (!step.ok) continue;
        checked++;
        const path = `${start} → ${word} → ${step.next}`;
        expect(step.word[0], path).toBe(step.word[0].toUpperCase()); // the typed word is a noun
        expect(step.next[0], path).toBe(step.next[0].toUpperCase()); // so is the next link
        expect(await find(step.next.toLowerCase()), path).toBeDefined(); // a real word
        expect(step.next, path).not.toMatch(/^(Lein|Chen)$/); // not a suffix
        // In its base form: the next link continues from itself unchanged.
        const again = await checkChainStep(step.next + 'haus', step.next);
        if (again.ok) expect(again.word.toLowerCase(), path).toBe((step.next + 'haus').toLowerCase());
      }
    }
    expect(checked).toBeGreaterThan(500);
  }, 60_000);

  it('beginnt mit einem alltäglichen, nicht gesperrten Substantiv, das sich gut fortsetzen lässt', async () => {
    for (let i = 0; i < 30; i++) {
      const start = await newChainStart(new Set());
      expect(start[0]).toBe(start[0].toUpperCase());
      expect(start).not.toMatch(/^(Arsch|Neger|Idiot)/);
      expect(await continuesWell(start), start).toBe(true);
    }
  }, 60_000);

  it('erkennt schlechte Startwörter', async () => {
    expect(await continuesWell('Haus')).toBe(true);
    expect(await continuesWell('Nation')).toBe(false); // mostly "national…"
  });
});

describe('Anfangsbuchstabe und Wortanfang', () => {
  it('zählt nur belegte Zusammensetzungen, die nicht im Wörterbuch stehen', async () => {
    expect(await lookup('Sockenschublade')).toMatchObject({ status: 'compound', word: 'Sockenschublade' });
    expect(await lookup('Salatteller')).toMatchObject({ status: 'compound' });
    expect(await lookup('Planstatt')).toEqual({ status: 'unknown' });
    expect(await lookup('Hauskatzenfutter')).toEqual({ status: 'unknown' });
  });

  it('kennt die Substantive aus dem Wiktionary, die in der Wortliste fehlen', async () => {
    for (const word of ['Rabattaktion', 'Rabattaktionen', 'Sonntagsspaziergang', 'Glücksschwein']) {
      expect((await lookup(word)).status, word).toBe('word');
    }
    // Not old spellings, names or places that Wiktionary also lists as nouns.
    for (const word of ['Fluß', 'Schiffahrt', 'Aachen']) {
      expect(await lookup(word), word).toEqual({ status: 'unknown' });
    }
    // English words and names spelled alike count, but the subtitles' count is theirs.
    expect((await find('over'))?.tier).toBe(4);
    expect((await find('apfelkuchen'))?.tier).toBeLessThanOrEqual(3);
  });
});

describe('Zungenspitze', () => {
  const kerze = { answer: { word: 'Kerze', tier: 2 as const }, order: [0, 4, 1, 2, 3] };

  it('akzeptiert die Lösung, unabhängig von Groß- und Kleinschreibung', async () => {
    expect(await checkTongueGuess('kerze', kerze, 1)).toMatchObject({ word: 'Kerze' });
  });

  it('akzeptiert ein anderes Wort, das zu den sichtbaren Buchstaben passt', async () => {
    // K _ _ _ E: "Kanne" fits as well.
    expect(await checkTongueGuess('Kanne', kerze, 2)).toMatchObject({ word: 'Kanne' });
  });

  it('lehnt Wörter ab, die nicht passen', async () => {
    expect(await checkTongueGuess('Kanne', { ...kerze, order: [0, 1, 2, 3, 4] }, 2)).toBeNull(); // K E _ _ _
    expect(await checkTongueGuess('Kerzen', kerze, 1)).toBeNull();
    expect(await checkTongueGuess('Kxyze', kerze, 1)).toBeNull();
  });
});

describe('Sperrliste', () => {
  it('Zungenspitze: der Anteil seltener Wörter folgt rareShare (Rollenwörter ausgenommen)', async () => {
    for (const [share, tier] of [
      [0, 2],
      [1, 3],
    ] as const) {
      for (let i = 0; i < 40; i++) {
        const puzzle = await newTonguePuzzle(new Set(), share);
        if (!puzzle.hint) expect(puzzle.answer.tier).toBe(tier);
      }
    }
  });

  it('Rätselwörter und Vorschläge enthalten nie gesperrte Wörter', async () => {
    for (let i = 0; i < 200; i++) expect((await newTonguePuzzle(new Set())).answer.hidden).toBeUndefined();
    for (const prefix of ['a', 'h', 'n', 'p', 's', 'w', 'ar', 'pi']) {
      for (let i = 0; i < 10; i++) {
        for (const e of await suggestions(prefix, new Set())) expect(e.hidden, e.word).toBeUndefined();
      }
    }
  });
});

describe('Personen in Vorschlägen', () => {
  const masculineAlone = async (word: string) => {
    const { byLower } = await loadLetter(fileLetter(word.toLowerCase()));
    return !isMaleRole(word.toLowerCase()) && feminineOf(word, byLower) !== undefined;
  };

  it('Wortkette: die weibliche Form vorn, auch wenn nur die männliche geläufig ist', async () => {
    const list = await chainSuggestions('Gehalt', new Set(), 40);
    const group = list.find((e) => [e.word, ...(e.variants ?? [])].includes('Gehaltsempfänger'));
    expect(group?.word).toBe('Gehaltsempfängerin');
    expect(group?.variants?.[0]).toBe('Gehaltsempfänger');
    for (const link of ['Gehalt', 'Staat', 'Haus', 'Bau', 'Kinder', 'Schul', 'Fußball']) {
      for (const e of await chainSuggestions(link, new Set(), 20)) expect(await masculineAlone(e.word), e.word).toBe(false);
    }
  });

  it('bei Rollen gegen das Klischee die männliche Form vorn', async () => {
    expect(await genderedSuggestion({ word: 'Tierpfleger', tier: 3 }, 'Tier')).toMatchObject({
      word: 'Tierpfleger',
      variants: ['Tierpflegerin'],
    });
    // Both forms familiar: the pair from the chain, reordered.
    expect(
      await genderedSuggestion({ word: 'Grundschullehrerin', tier: 3, variants: ['Grundschullehrer'] }, 'Grundschule'),
    ).toMatchObject({ word: 'Grundschullehrer', variants: ['Grundschullehrerin'] });
    expect(await genderedSuggestion({ word: 'Gehaltsempfänger', tier: 4 }, 'Gehalt')).toMatchObject({
      word: 'Gehaltsempfängerin',
      variants: ['Gehaltsempfänger'],
    });
    // No person: unchanged.
    expect(await genderedSuggestion({ word: 'Hausdach', tier: 3 }, 'Haus')).toEqual({ word: 'Hausdach', tier: 3 });
    // Wieder wach? after "Erz": Erzieher may come in the masculine form.
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) for (const e of await suggestions('erz', new Set())) seen.add(e.word);
    expect(seen).toContain('Erzieher');
  });

  it('Wieder wach?: Personen in der weiblichen Form, Geräte bleiben Geräte', async () => {
    for (let i = 0; i < 20; i++) {
      for (const prefix of ['foto', 'leh', 'f', 'k', 'b', 'arb']) {
        for (const e of await suggestions(prefix, new Set())) expect(await masculineAlone(e.word), e.word).toBe(false);
      }
    }
    // The rare exception: the feminine form's umlaut falls into the beginning
    // (Zahnärztin after "Zahna"): the masculine form alone rather than none.
    const afterZahna = new Set<string>();
    for (let i = 0; i < 30; i++) for (const e of await suggestions('zahna', new Set())) afterZahna.add(e.word);
    expect(afterZahna).toContain('Zahnarzt');
    // But where the feminine form fits, it alone (after "Zahn" and "Z").
    for (const prefix of ['zahn', 'z']) {
      const seen = new Set<string>();
      for (let i = 0; i < 100; i++) for (const e of await suggestions(prefix, new Set())) seen.add(e.word);
      expect(seen, prefix).not.toContain('Zahnarzt');
    }
    // Only the word's own feminine form counts, not that of its last part (Druckerin, Trägerin).
    const { byLower } = await loadLetter('l');
    expect(feminineOf('Laserdrucker', byLower)).toBeUndefined();
    expect(feminineOf('Fotograf', (await loadLetter('f')).byLower)?.word).toBe('Fotografin');
    expect(isMaleRole('kitaerzieher')).toBe(true);
    expect(isMaleRole('lehrer')).toBe(false);
  });
});

describe('Kettenglieder aus substantivierten Adjektiven', () => {
  // Wiktionary names them in the strong form (der Kranke: "Kranker|Pfleger").
  it.each([
    ['Kranke', 'Krankenpfleger', 'Pfleger'],
    ['Kranke', 'Krankenpflegerin', 'Pflegerin'],
    ['Kranke', 'Krankenhaus', 'Haus'],
    ['Kranke', 'Krankenversicherung', 'Versicherung'],
    ['Alte', 'Altenpfleger', 'Pfleger'],
    ['Alte', 'Altenheim', 'Heim'],
  ])('nach „%s“ zählt %s und geht mit %s weiter', async (link, word, next) => {
    expect(await checkChainStep(word, link)).toMatchObject({ ok: true, next });
  });
});

describe('Regionale Wörter', () => {
  // Wiktionary labels their main meaning with regions only (Rodel: "Bayern, Österreich").
  const REGIONAL = ['Rodel', 'Rodeln', 'Semmel', 'Bussi', 'Gockel', 'Brotzeit', 'Kassa'];

  it('zählen beim Tippen, werden aber nie vorgeschlagen', async () => {
    for (const word of REGIONAL) {
      expect((await lookup(word)).status, word).toBe('word');
      expect((await find(word.toLowerCase()))?.rare, word).toBe(true);
    }
    for (let i = 0; i < 30; i++) {
      for (const prefix of ['rod', 'sem', 'bus', 'goc']) {
        for (const e of await suggestions(prefix, new Set())) expect(e.rare, e.word).toBeUndefined();
      }
    }
    for (let i = 0; i < 200; i++) expect((await newTonguePuzzle(new Set())).answer.rare).toBeUndefined();
  });

  it('nur wenn sie bloß regional sind: was überall gängig ist, bleibt ein Vorschlag', async () => {
    // Everyday or common (Brötchen, Metzger), or labelled "besonders"/"tendenziell mehr" (Knödel, Zehe).
    for (const word of ['Brötchen', 'Metzger', 'Januar', 'Knödel', 'Zehe', 'Aubergine']) {
      expect((await find(word.toLowerCase()))?.rare, word).toBeUndefined();
    }
  });
});

describe('Sackgassen', () => {
  it('erkennt, wenn nichts Geläufiges weiterführt', async () => {
    const { isDeadEnd } = await import('./puzzles');
    expect(await isDeadEnd('Löscher', new Set())).toBe(true);
    expect(await isDeadEnd('Tür', new Set())).toBe(false);
    // Once the familiar continuations are used up, it is a dead end too.
    const used = new Set<string>();
    for (const e of await chainSuggestions('Putzer', new Set(), 50)) used.add(e.word.toLowerCase());
    expect(await isDeadEnd('Putzer', used)).toBe(true);
  });
});

describe('Themenrätsel', () => {
  it('verrät den Begriff nicht in seiner Umschreibung', () => {
    for (const [theme, words] of Object.entries(THEMES)) {
      expect(new Set(words.map((w) => w.word)).size, theme).toBe(words.length);
      for (const { word, hint } of words) {
        expect(word, theme).toMatch(/^[A-ZÄÖÜ][a-zäöüß]+$/);
        // Not the word, nor its first part (Frauen|wahlrecht, Kinder|schutz).
        expect(hint.toLowerCase(), word).not.toContain(word.toLowerCase().slice(0, Math.max(5, word.length - 4)));
      }
    }
  });

  it('stellt Begriffe aus dem Thema, mit Umschreibung, und nimmt sie als Lösung an', async () => {
    for (const theme of ['equality', 'kita'] as const) {
      const words = new Map(THEMES[theme].map((w) => [w.word, w.hint]));
      const seen = new Set<string>();
      for (let i = 0; i < 10; i++) {
        const puzzle = await newThemePuzzle(theme, seen);
        expect(words.get(puzzle.answer.word), puzzle.answer.word).toBe(puzzle.hint);
        expect(seen.has(puzzle.answer.word.toLowerCase())).toBe(false);
        seen.add(puzzle.answer.word.toLowerCase());
        expect(await checkTongueGuess(puzzle.answer.word.toLowerCase(), puzzle, 1)).toMatchObject({
          word: puzzle.answer.word,
        });
      }
    }
  });
});

describe('Rollen gegen das Klischee', () => {
  it('stehen alle als Substantiv im Wörterbuch, mit „sie“ oder „er“ in der Umschreibung', async () => {
    for (const { word, hint } of ROLE_WORDS) {
      expect((await find(word.toLowerCase()))?.word, word).toBe(word);
      // The gender is the point: never a masculine form standing for everyone.
      expect(hint, word).toMatch(word.endsWith('in') || word.endsWith('frau') ? /^Sie / : /^Er /);
      expect(hint.toLowerCase(), word).not.toContain(word.toLowerCase().slice(0, Math.max(5, word.length - 4)));
    }
  });

  it('kommen als Rätselwort vor, mit ihrer Umschreibung', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.01);
    try {
      const puzzle = await newTonguePuzzle(new Set());
      const role = ROLE_WORDS.find((r) => r.word === puzzle.answer.word);
      expect(role).toBeDefined();
      expect(puzzle.hint).toBe(role!.hint);
    } finally {
      random.mockRestore();
    }
  });

  it('erkennt männliche Personenwörter, zu denen es eine weibliche Form gibt', async () => {
    const has = (w: string) => find(w).then((e) => e !== undefined);
    const known = new Set<string>();
    for (const w of ['fotografin', 'kollegin', 'ärztin', 'köchin', 'bäuerin', 'bauarbeiterin']) if (await has(w)) known.add(w);
    const sync = (w: string) => known.has(w);
    expect(isMasculinePerson('Fotograf', sync)).toBe(true);
    expect(isMasculinePerson('Kollege', sync)).toBe(true);
    expect(isMasculinePerson('Arzt', sync)).toBe(true);
    expect(isMasculinePerson('Koch', sync)).toBe(true);
    expect(isMasculinePerson('Bauer', sync)).toBe(true);
    expect(isMasculinePerson('Bauarbeiter', sync)).toBe(true);
    expect(isMasculinePerson('Fotografin', sync)).toBe(false);
    expect(isMasculinePerson('Haus', sync)).toBe(false);
  });

  it('ohne Umschreibung kommt nie die männliche Form für alle (Fotograf, Bauarbeiter …)', async () => {
    const random = vi.spyOn(Math, 'random');
    try {
      for (let i = 0; i < 300; i++) {
        // Past the role words, into the general pool.
        random.mockReturnValueOnce(0.99);
        const puzzle = await newTonguePuzzle(new Set());
        // Adjectives (formal, Formalin) are no people.
        if (puzzle.hint || puzzle.answer.word[0] === puzzle.answer.word[0].toLowerCase()) continue;
        const lower = puzzle.answer.word.toLowerCase();
        const candidates = [lower + 'in', lower.replace(/e$/, '') + 'in'];
        for (const f of candidates) expect(await find(f), `${puzzle.answer.word} → ${f}`).toBeUndefined();
      }
    } finally {
      random.mockRestore();
    }
  });
});

describe('Wortkette für Kinder', () => {
  it('beginnt mit einem Wort aus der Kinderwelt, das sich gut fortsetzen lässt', async () => {
    const start = await newKidsStart(new Set());
    expect(KIDS_STARTS).toContain(start);
    let good = 0;
    for (const word of KIDS_STARTS) if (await continuesWell(word)) good++;
    expect(good).toBeGreaterThanOrEqual(KIDS_STARTS.length - 3);
  });

  it('belohnt jede Runde, auch eine ohne Wörter', () => {
    expect(kidsLevel(0).emoji).toBe('🌱');
    expect(kidsLevel(1).emoji).toBe('🐣');
    expect(kidsLevel(9).emoji).toBe('🦊');
    expect(kidsLevel(100).emoji).toBe('🦄');
    // Every level is reached at some point, and has something kind to say.
    for (const [i, level] of KIDS_LEVELS.entries()) {
      expect(kidsLevel(level.from)).toBe(level);
      if (i > 0) expect(level.from).toBeGreaterThan(KIDS_LEVELS[i - 1].from);
      expect(level.praise.length).toBeGreaterThan(20);
    }
    expect(inventedPraise(0)).toBeNull();
    expect(inventedPraise(3)).toContain('3 Wörter');
  });

  it('zählt echte und ausgedachte Wörter', async () => {
    expect(await checkKidsStep('Sonnenblume', 'Sonne')).toMatchObject({ ok: true, source: 'word', next: 'Blume' });
    expect(await checkKidsStep('Sonnenpinguin', 'Sonne')).toMatchObject({
      ok: true,
      word: 'Sonnenpinguin',
      source: 'invented',
      next: 'Pinguin',
      points: 1,
    });
    expect(await checkKidsStep('ballgiraffen', 'Ball')).toMatchObject({
      ok: true,
      word: 'Ballgiraffen',
      source: 'invented',
      next: 'Giraffe',
    });
    // Not just any letters after the link, and not with another start.
    expect(await checkKidsStep('Sonnenxyz', 'Sonne')).toMatchObject({ ok: false });
    expect(await checkKidsStep('Mondhund', 'Sonne')).toMatchObject({ ok: false, reason: 'start' });
  });
});


describe('ss statt ß (Schweiz, Tastaturen ohne ß)', () => {
  it('nimmt „ss“, wo nur die Form mit ß ein Wort ist', async () => {
    expect(await lookup('Strasse')).toMatchObject({ status: 'word' });
    expect(await lookup('Fussballspiel')).toMatchObject({ status: 'word' });
    expect(await lookup('Grossstadtdschungel')).toMatchObject({ status: 'word', entry: { word: 'Großstadtdschungel' } });
    // Masse is a word of its own, not Maße.
    expect(await lookup('Masse')).toMatchObject({ status: 'word', entry: { word: 'Masse' } });
  });

  it('gilt in der Wortkette, der Zungenspitze und im Tagesrätsel', async () => {
    expect(await checkChainStep('Fussball', 'Fuß')).toMatchObject({ ok: true, word: 'Fußball', next: 'Ball' });
    expect(await checkKidsStep('Fussball', 'Fuß')).toMatchObject({ ok: true, word: 'Fußball' });
    const strasse = { answer: { word: 'Straße', tier: 1 as const }, order: [0, 1, 2, 3, 4, 5] };
    expect((await checkTongueGuess('Strasse', strasse, 1))?.word).toBe('Straße');
    expect(await checkDailyGuess('Strasse', 'Straße', [0], [])).toBe('solved');
  });
});
