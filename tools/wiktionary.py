"""Word structure from the German Wiktionary (CC BY-SA 4.0), for the word chain.

From every German noun entry in a pages-articles dump this reads:
  * the compound structure from "Herkunft": "Determinativkompositum aus den
    Substantiven Haus und Tür" -> Haustür = Haus + Tür,
  * derivations and the word they are formed from: "Ableitung zu Handwerk"
    -> Handwerker comes from Handwerk,
  * loanwords that only look like compounds ("Plantage": entlehnt aus dem
    Französischen, not Plan + Tage),
  * the inflected forms from the declension table (Hausmänner -> Hausmann),
  * nouns whose main meaning is marked rare, old or regional ("selten: Maurer"),
  * names that are no words: surnames and first names (Merkel, Pablo).

Reading the whole dump takes a few minutes, so the result is cached next to
the dump in tools/.cache/ and only rebuilt when the dump or FORMAT changes.
"""

import bz2
import json
import re
from pathlib import Path

# Bump when the extraction below changes, to rebuild the cache.
FORMAT = 10

LINK = re.compile(r"\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]")
COMPOUND = re.compile(r"[Kk]ompositum|zusammengesetzt|Zusammensetzung")
DERIVED = re.compile(r"Ableitung|abgeleitet|Derivation|Movierung|moviert|\[\[Motion|Substantivierung|substantiviert|Konversion|Nominalisierung")
LOAN = re.compile(r"entlehnt|Entlehnung|\[\[Lehnwort")
# Where the description of the parts ends and the history begins.
CLAUSE_END = re.compile(r";|&lt;ref| – |:''")
PARENS = re.compile(r"\([^()]*\)")
# Grammar terms linked in Herkunft, not parts of the word.
TERMS = {
    "ableitung", "adjektiv", "adverb", "bestimmungswort", "derivatem", "gebundenes lexem", "grundwort", "konfix", "lexem", "verbstamm", "determinativkompositum", "fugenelement",
    "gleitlaut", "kompositum", "kurzwort", "nomen", "numerale", "partizip", "präfix",
    "präposition", "stamm", "subst.", "substantiv", "suffix", "verb", "wortstamm", "zusammensetzung",
}
NOUN_SECTION = "=== {{Wortart|Substantiv|Deutsch}}"
NAME = re.compile(r"\{\{Wortart\|(Nachname|Vorname)\|Deutsch\}\}")
# Labels on a meaning that make a word a poor suggestion: Mauermann, "selten: Maurer".
RARE_LABEL = re.compile(r"\b(selten|veraltet|veraltend|regional|landschaftlich|mundartlich|dialektal)\b")
# Labels are italic ('' selten: '') or templates ({{K|veraltet}}) before the meaning itself.
LABELS = re.compile(r"''([^']*)''|\{\{([^}]*)\}\}")


def _is_term(link: str) -> bool:
    lower = link.lower()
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


def _read_entry(title: str, text: str, out: dict) -> None:
    section = _german_section(title, text)
    if section is None:
        return
    subs = section.split("\n=== ")[1:]
    headers = [sub.split("\n", 1)[0] for sub in subs]
    # Only a name (Merkel, Mettmann), not also a word (Hausmann, Wagner).
    if headers and all(NAME.search(h) for h in headers):
        out["names"].append(title)  # as spelled: "Lang" is a name, "lang" a word
    for sub, header in zip(subs, headers):
        if not ("=== " + sub).startswith(NOUN_SECTION) or NAME.search(header):
            continue
        table = re.search(r"\{\{Deutsch Substantiv Übersicht(.*?)\n\}\}", sub, re.S)
        if table:
            for form in re.findall(r"\|[^=|\n]*(?:Singular|Plural)[^=|\n]*=([^\n|]*)", table.group(1)):
                form = form.strip()
                if form and form != title and re.fullmatch(r"[A-Za-zÄÖÜäöüß]+", form):
                    out["forms"].setdefault(form.lower(), title.lower())
        meaning = re.search(r"\{\{Bedeutungen\}\}\n:\[1\]([^\n]*)", sub)
        labels = LABELS.findall(meaning.group(1).split("[[", 1)[0]) if meaning else []
        if any(RARE_LABEL.search(a or b) for a, b in labels):
            out["rare"].append(title.lower())
        herkunft = re.search(r"\{\{Herkunft\}\}\n((?::.*\n?)+)", sub)
        if herkunft:
            text = herkunft.group(1)
            parts = _parts(title, text)
            base = None if parts else _base(title, text)
            if parts:
                out["compounds"][title.lower()] = parts
            elif base:
                out["derived"][title.lower()] = base
            elif LOAN.search(text) and not COMPOUND.search(text) and "Lehnübersetzung" not in text:
                out["loans"].append(title.lower())
        return  # the first noun section is the main meaning


def _extract(dump: Path) -> dict:
    out: dict = {"compounds": {}, "derived": {}, "loans": [], "rare": [], "names": [], "forms": {}}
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
    "rare": [lemma], "names": [name], "forms": {form: lemma}}, all with lower-case keys
    except names, which keep their spelling."""
    cache = dump.with_name(f"{dump.name}.morphology-v{FORMAT}.json")
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    print(f"reading {dump.name} (takes a few minutes, cached afterwards)")
    data = _extract(dump)
    cache.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data
