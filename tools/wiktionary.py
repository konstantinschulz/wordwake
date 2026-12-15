"""Word structure from the German Wiktionary (CC BY-SA 4.0), for the word chain.

From every German noun entry in a pages-articles dump this reads:
  * the compound structure from "Herkunft": "Determinativkompositum aus den
    Substantiven Haus und Tür" -> Haustür = Haus + Tür,
  * derivations and the word they are formed from: "Ableitung zu Handwerk"
    -> Handwerker comes from Handwerk,
  * loanwords that only look like compounds ("Plantage": entlehnt aus dem
    Französischen, not Plan + Tage; Mustang: vom neuenglischen mustang),
  * the words other entries list as formed from them: "Muss" lists Mussehe, so
    Mussehe = Muss + Ehe even without an entry of its own,
  * the inflected forms from the declension table (Hausmänner -> Hausmann),
  * nouns whose main meaning is marked rare, old or regional ("selten: Maurer"),
  * names that are no words: surnames and first names (Merkel, Pablo),
  * place names (Mailand, Thailand): no compounds, whatever they look like,
  * nouns whose pronunciation has no secondary stress: compounds have one on
    their head (Haustür ˈhaʊ̯sˌtyːɐ̯), simple words do not (Polster ˈpɔlstɐ),
  * the German verbs, for nominalised verbs: Rad|fahren ends in "fahren",
    Mut|maßen in no verb,
  * the first one or two meanings of every German word, as short plain text
    (Quacksalber: "abwertend: jemand, der mit unzulänglichen Mitteln zu
    heilen versucht"), shown after a round for rare words,
  * words of Greek or Latin origin (Herkunft names the language): with a
    medical or scientific label, they are jargon (Anamnese, Hypophyse),
  * every German noun with its inflected forms, as spelled: the word list
    lacks many compounds (Rabattaktion, Sonntagsspaziergang). Old spellings
    (Fluß, Schiffahrt) have no noun section of their own and stay out, and
    so do nouns that are also names (Aachen, Afrika, Abel).

Reading the whole dump takes a few minutes, so the result is cached next to
the dump in tools/.cache/ and only rebuilt when the dump or FORMAT changes.
"""

import bz2
import html
import json
import re
import unicodedata
from pathlib import Path

# Bump when the extraction below changes, to rebuild the cache.
FORMAT = 20

LINK = re.compile(r"\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]")
COMPOUND = re.compile(r"[Kk]ompositum|zusammengesetzt|Zusammensetzung")
DERIVED = re.compile(r"Ableitung|abgeleitet|Derivation|Movierung|moviert|\[\[Motion|Substantivierung|substantiviert|Konversion|Nominalisierung")
LOAN = re.compile(r"entlehnt|Entlehnung|\[\[Lehnwort")
# Without those words, a loan shows in the language Herkunft names first, the
# word's direct source: Mustang "vom neuenglischen mustang", Muskat "über
# altfranzösisch muscate"; Brot "althochdeutsch brōt" is no loan. Native words
# often cite related foreign words later, and German compounds are sometimes
# modelled on foreign ones (Sauerstoff, Zimmermann), so the source word cited
# right after the language must also sound like the word itself.
NATIVE = "hochdeutsch|deutsch|germanisch|niederdeutsch|sächsisch|fränkisch"
FOREIGN = (
    "lateinisch|griechisch|französisch|englisch|italienisch|spanisch|portugiesisch|arabisch|türkisch|russisch"
    "|polnisch|tschechisch|japanisch|chinesisch|hebräisch|persisch|ungarisch|niederländisch|jiddisch|sanskrit"
    "|malaiisch|schwedisch|norwegisch|dänisch|okzitanisch|provenzalisch|amerikanisch|keltisch|slawisch"
    "|romanisch|hindi|koreanisch|aztekisch|nahuatl|quechua|tupi|indianisch|mexikanisch"
)
LANGUAGE = re.compile(
    r"(?<![a-zäöü])(?:alt|mittel|neu|spät|früh|vulgär|kirchen|ur|spätmittel|frühneu|west|indo)?"
    rf"({NATIVE}|{FOREIGN})(?:e[nrsm]?)?\b",
    re.I,
)
# Words formed after a foreign model, not taken over: Lehnübersetzung, Anlehnung.
MODELLED = re.compile(r"Anlehnung|Lehnübersetzung|Lehnbildung|Lehnprägung|Entsprechung|Scheinentlehnung|nachgebildet|Nachbildung")
ETYMON = re.compile(r"\{\{Ü\|[a-z-]+\|([^}|]+)\}\}|\"([^\"{]+)\"")
# Where the description of the parts ends and the history begins.
CLAUSE_END = re.compile(r";|&lt;ref| – |:''")
PARENS = re.compile(r"\([^()]*\)")
# Grammar terms linked in Herkunft, not parts of the word.
TERMS = {
    "ableitung", "adjektiv", "adverb", "bestimmungswort", "derivatem", "gebundenes lexem", "grundwort", "konfix", "lexem", "verbstamm", "determinativkompositum", "fugenelement",
    "gleitlaut", "kompositum", "kurzwort", "nomen", "numerale", "partizip", "präfix",
    "präposition", "stamm", "subst.", "substantiv", "suffix", "verb", "wortstamm", "zusammensetzung",
    # "aus dem substantivierten Adjektiv krank" (Krankenhaus), "gebundenes lexikalisches Morphem".
    "substantiviert", "substantivierung", "gebundenes lexikalisches morphem", "morphem",
}
NOUN_SECTION = "=== {{Wortart|Substantiv|Deutsch}}"
NAME = re.compile(r"\{\{Wortart\|(Nachname|Vorname)\|Deutsch\}\}")
PLACE = re.compile(r"\{\{Wortart\|Toponym\|Deutsch\}\}")
VERB_SECTION = "=== {{Wortart|Verb|Deutsch}}"
# A noun section that is also a name of some kind: Aachen, Afrika, Abel.
PROPER = re.compile(r"\{\{Wortart\|(Toponym|Eigenname|Vorname|Nachname|Göttername|Bauwerksname|Straßenname|Abkürzung)\|")
IPA = re.compile(r"\{\{Lautschrift\|([^}]*)\}\}")
# Labels on a meaning that make a word a poor suggestion: Mauermann, "selten: Maurer".
RARE_LABEL = re.compile(r"\b(selten|veraltet|veraltend|regional|landschaftlich|mundartlich|dialektal)\b")
# Labels are italic ('' selten: '') or templates ({{K|veraltet}}) before the meaning itself.
LABELS = re.compile(r"''([^']*)''|\{\{([^}]*)\}\}")


def _is_term(link: str) -> bool:
    lower = link.lower()
    # A page of another namespace: [[Hilfe:Gebundenes Lexem]].
    if ":" in lower:
        return True
    return lower in TERMS or re.sub(r"(en|e|es|s|n)$", "", lower) in TERMS


def _german_section(title: str, text: str) -> str | None:
    start = text.find(f"== {title} ({{{{Sprache|Deutsch}}}}) ==")
    if start < 0:
        return None
    end = text.find("\n== ", start + 1)
    return text[start : end if end > 0 else None]


def _parts(title: str, herkunft: str) -> tuple[str, str] | None:
    """First part and head of a compound, or None if Herkunft does not name them."""
    match = COMPOUND.search(herkunft)
    if not match:
        return None
    clause = PARENS.sub("", herkunft[match.start() :])
    end = CLAUSE_END.search(clause, 1)
    links = [
        l.strip()
        for l in LINK.findall(clause[: end.start()] if end else clause)
        if not _is_term(l.strip())
    ]
    lower = title.lower()
    for i in range(len(links) - 1, 0, -1):
        head = links[i]
        # The head ends the word and is a noun: Haus|tür, Kind|er|stube.
        if head[:1].isupper() and 2 <= len(head) < len(title) and lower.endswith(head.lower()):
            first = next((l for l in links[:i] if not l.startswith("-") and l[:1].isalpha()), None)
            return (first, head) if first else None
    return None


def _fold(word: str) -> str:
    return word.lower().replace("ä", "a").replace("ö", "o").replace("ü", "u")


def _base(title: str, herkunft: str) -> str | None:
    """The word a derivation is formed from: Handwerker <- Handwerk, Arbeitslosigkeit <- arbeitslos."""
    match = DERIVED.search(herkunft)
    if not match:
        return None
    clause = PARENS.sub("", herkunft[match.start() :])
    end = CLAUSE_END.search(clause, 1)
    for link in LINK.findall(clause[: end.start()] if end else clause):
        link = link.strip()
        if _is_term(link) or not link[:1].isalpha() or link.startswith("-") or len(link) < 3:
            continue
        # The word starts with its base (Bergsteiger <- bergsteigen, Händler <- handeln).
        stem = _fold(link)[: max(3, len(link) - 3)]
        return link if _fold(title).startswith(stem) and len(link) < len(title) + 2 else None
    return None


def _sound(word: str) -> str:
    """The word as spelled in German, roughly: muscate and Muskat, mustang and Mustang agree."""
    word = unicodedata.normalize("NFKD", word.lower())
    word = "".join(c for c in word if not unicodedata.combining(c))
    for a, b in (("ph", "f"), ("c", "k"), ("y", "i"), ("qu", "kw"), ("th", "t")):
        word = word.replace(a, b)
    return re.sub(r"[^a-z]", "", word)


def _borrowed(title: str, herkunft: str) -> bool:
    """Whether Herkunft names a foreign word as the direct source of this one."""
    if LOAN.search(herkunft):
        return "Lehnübersetzung" not in herkunft
    line = herkunft.split("\n", 1)[0]
    language = LANGUAGE.search(line)
    if not language or MODELLED.search(line) or not re.fullmatch(FOREIGN, language.group(1).lower()):
        return False
    after = line[language.end() : language.end() + 200].replace("''", '"')
    for match in ETYMON.finditer(after):
        source = _sound(match.group(1) or match.group(2))
        if source:
            return source[:4] == _sound(title)[:4]
    return False


def _formed(title: str, section: str, out: dict) -> None:
    """Nouns listed under Wortbildungen that start with this word: Muss -> Mussehe.
    The longest such base wins (Haustürschlüssel: Haustür, not Haus)."""
    block = re.search(r"\{\{Wortbildungen\}\}\n((?::.*\n?)+)", section)
    if not block:
        return
    lower = title.lower()
    for link in LINK.findall(block.group(1)):
        link = link.strip()
        word = link.lower()
        if link[:1].isupper() and word.startswith(lower) and len(word) >= len(lower) + 3:
            if len(out["formed"].get(word, "")) < len(title):
                out["formed"][word] = title


# Labels before a meaning, as Wiktionary abbreviates them ({{ugs.}}, {{K|abw.}}):
# spelled out; grammar labels are dropped (see GRAMMAR).
LABEL_WORDS = {
    "ugs.": "umgangssprachlich", "umgangssprachlich": "umgangssprachlich", "übertr.": "übertragen",
    "übertragen": "übertragen", "fig.": "übertragen", "figurativ": "übertragen", "abw.": "abwertend",
    "abwertend": "abwertend", "pejorativ": "abwertend", "veraltet": "veraltet", "veraltend": "veraltend",
    "österr.": "österreichisch", "schweiz.": "schweizerisch", "südd.": "süddeutsch", "norddt.": "norddeutsch",
    "fachspr.": "fachsprachlich", "scherzh.": "scherzhaft", "geh.": "gehoben", "salopp": "salopp",
    "derb": "derb", "vulg.": "vulgär", "landsch.": "landschaftlich", "regional": "regional",
    "selten": "selten", "bildungsspr.": "bildungssprachlich", "ironisch": "ironisch", "ostdt.": "ostdeutsch",
}
# Grammar in a label: "ohne Plural", "transitiv", "meist im Plural", "zu [2]".
GRAMMAR = re.compile(
    r"Plural|Pl\.|Singular|Sg\.|trans|refl|Dativ|Akkusativ|Genitiv|Hilfsverb|unpersönlich|Partizip|^zu\b|^auch\b|^meist\b|^kein",
    re.I,
)
# A Herkunft that names Greek or Latin: a learned word.
CLASSICAL = re.compile(r"griechisch|lateinisch", re.I)
# Meanings are cut after this many characters, at a word.
MEANING_LIMIT = 100


def _label(template: str) -> str:
    """A label template as text ("umgangssprachlich: "), or nothing."""
    name, *params = [p.strip() for p in template.split("|")]
    words = params if name == "K" else [name]
    out = []
    for word in words:
        if not word or "=" in word or word in ("und", "oder") or GRAMMAR.search(word):
            continue
        if word in LABEL_WORDS:
            out.append(LABEL_WORDS[word])
        elif name == "K" and "." not in word:
            out.append(word)  # a field: {{K|Medizin}}
    return ", ".join(out) + ": " if out else ""


def _italic_label(label: str) -> str:
    """An italic label (''Medizin:'', ''ohne Plural:''): kept unless it is grammar."""
    text = label.strip()
    return "" if GRAMMAR.search(text) else text + " "


def plain_meaning(line: str) -> str:
    """One meaning from Wiktionary markup as short plain text."""
    s = html.unescape(line)
    s = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<[^>]+>", "", s)
    s = re.sub(r"\{\{([^{}]*)\}\}", lambda m: _label(m.group(1)), s)
    s = re.sub(r"\{\{[^}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"''([^']*?:)''", lambda m: _italic_label(m.group(1)), s)
    s = s.replace("'''", "").replace("''", "")
    s = re.sub(r"\[\d+[a-z]?\]", "", s)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([,;:])", r"\1", s)
    s = re.sub(r"(:\s*)+", ": ", s).strip(" ;,:")
    if len(s) > MEANING_LIMIT:
        s = s[:MEANING_LIMIT].rsplit(" ", 1)[0].rstrip(",;:–- ") + " …"
    return s


def _meanings(section: str) -> list[str]:
    """The first one or two meanings of the first part of speech that has any."""
    for sub in section.split("\n=== ")[1:]:
        block = re.search(r"\{\{Bedeutungen\}\}\n((?::.*\n?)+)", sub)
        if not block:
            continue
        out: list[str] = []
        for line in re.findall(r"^:\[\d+\]([^\n]*)", block.group(1), re.M):
            text = plain_meaning(line)
            if len(text) >= 3 and text not in out:
                out.append(text)
            if len(out) == 2:
                break
        return out
    return []


def _read_entry(title: str, text: str, out: dict) -> None:
    section = _german_section(title, text)
    if section is None:
        return
    meanings = _meanings(section)
    if meanings:
        out["meanings"][title] = meanings
    origin = re.search(r"\{\{Herkunft\}\}\n((?::.*\n?)+)", section)
    if origin and CLASSICAL.search(origin.group(1)):
        out["classical"].append(title)
    subs = section.split("\n=== ")[1:]
    headers = [sub.split("\n", 1)[0] for sub in subs]
    # Only a name (Merkel, Mettmann), not also a word (Hausmann, Wagner).
    if headers and all(NAME.search(h) for h in headers):
        out["names"].append(title)  # as spelled: "Lang" is a name, "lang" a word
    if any(PROPER.search(h) for h in headers):
        out["proper"].append(title)
    if any(PLACE.search(h) for h in headers):
        out["places"].append(title.lower())
    if any(("=== " + h).startswith(VERB_SECTION) for h in headers):
        out["verbs"].append(title.lower())
    for sub, header in zip(subs, headers):
        if not ("=== " + sub).startswith(NOUN_SECTION) or NAME.search(header):
            continue
        common = not PROPER.search(header)
        # Nominalised adjectives and verbs: der Gebildete, das Klicken, das Miteinander.
        herkunft = re.search(r"\{\{Herkunft\}\}\n((?::.*\n?)+)", sub)
        if "adjektivische Deklination" in header or (
            herkunft and re.search(r"Substantivierung|substantiviert|Konversion|Nominalisierung", herkunft.group(1))
        ):
            out["converted"].append(title.lower())
        if common:
            out["nouns"].append(title)
        table = re.search(r"\{\{Deutsch Substantiv Übersicht(.*?)\n\}\}", sub, re.S)
        if table:
            for form in re.findall(r"\|[^=|\n]*(?:Singular|Plural)[^=|\n]*=([^\n|]*)", table.group(1)):
                form = form.strip()
                if form and form != title and re.fullmatch(r"[A-Za-zÄÖÜäöüß]+", form):
                    out["forms"].setdefault(form.lower(), title.lower())
                    if common:
                        out["nouns"].append(form)
        meaning = re.search(r"\{\{Bedeutungen\}\}\n:\[1\]([^\n]*)", sub)
        labels = LABELS.findall(meaning.group(1).split("[[", 1)[0]) if meaning else []
        if any(RARE_LABEL.search(a or b) for a, b in labels):
            out["rare"].append(title.lower())
        _formed(title, sub, out)
        # Only the transcriptions before the meanings: those of the word itself.
        ipa = IPA.findall(sub.split("{{Bedeutungen}}", 1)[0])
        if ipa and not any("ˌ" in i for i in ipa):
            out["flat"].append(title.lower())
        herkunft = re.search(r"\{\{Herkunft\}\}\n((?::.*\n?)+)", sub)
        if herkunft:
            text = herkunft.group(1)
            parts = _parts(title, text)
            base = None if parts else _base(title, text)
            if parts:
                out["compounds"][title.lower()] = parts
            elif base:
                out["derived"][title.lower()] = base
            elif not COMPOUND.search(text) and _borrowed(title, text):
                out["loans"].append(title.lower())
        return  # the first noun section is the main meaning


def _extract(dump: Path) -> dict:
    out: dict = {
        "compounds": {}, "derived": {}, "loans": [], "rare": [], "names": [], "forms": {}, "formed": {},
        "places": [], "verbs": [], "flat": [], "nouns": [], "proper": [], "converted": [], "meanings": {}, "classical": [],
    }
    title, lines, in_text = "", [], False
    with bz2.open(dump, "rt", encoding="utf-8") as f:
        for line in f:
            if in_text:
                lines.append(line)
                if "</text>" in line:
                    in_text = False
                    _read_entry(title, "".join(lines), out)
            elif "<title>" in line:
                title = line.strip()[7:-8]
            elif "<text" in line and ":" not in title and not line.rstrip().endswith("/>"):
                lines, in_text = [line], "</text>" not in line
                if not in_text:
                    _read_entry(title, line, out)
    return out


def morphology(dump: Path) -> dict:
    """{"compounds": {lemma: (first, head)}, "derived": {lemma: base}, "loans": [lemma],
    "rare": [lemma], "names": [name], "forms": {form: lemma}, "formed": {word: base},
    "places": [place], "verbs": [verb], "flat": [noun without secondary stress],
    "nouns": [every noun and its forms, as spelled], "proper": [titles that are also names, as spelled],
    "converted": [nominalised adjectives and verbs], "meanings": {title: [one or two meanings]},
    "classical": [titles of Greek or Latin origin]},
    all with lower-case keys
    except names, which keep their spelling."""
    cache = dump.with_name(f"{dump.name}.morphology-v{FORMAT}.json")
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    print(f"reading {dump.name} (takes a few minutes, cached afterwards)")
    data = _extract(dump)
    cache.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data
