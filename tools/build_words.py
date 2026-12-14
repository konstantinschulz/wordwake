#!/usr/bin/env python3
"""Build the per-letter word files in public/words/ from two open sources.

Sources (downloaded on demand into tools/.cache/, pinned to fixed commits and
checked against SHA-256 sums, so every build produces the same word files):
  * enz/german-wordlist (CC0): which words are valid, with correct capitalisation.
  * hermitdave/FrequencyWords, de_full 2018 (CC BY-SA 4.0): how common a word is.
Plus the German Wiktionary (CC BY-SA 4.0) for how words are built
(tools/wiktionary.py), and for the nouns the word list lacks (Rabattaktion): always the newest finished dump, checked against the
SHA-1 Wikimedia lists for it; see wiktionary_dump().

public/words/ is not tracked in git: `npm run build` runs this script first.
To update a source, change its commit and checksum below.

Output: public/words/<letter>.json for a..z, each
  {"w": ["Abend", ...], "t": "1243...", "h": [17, 942, ...]}
where t[i] is the rarity tier of w[i]:
  1 = everyday, 2 = common, 3 = uncommon, 4 = rare / not in the frequency list,
h lists the indices of words on tools/blocklist.txt (valid when typed, but
never shown by the app on its own), s the tier-4 words that the subtitles
still use (at least twice: Klinkenputzer, not Mauermann), r the words
Wiktionary marks as rare, old or regional: tier 4 with "selten: Maurer" and the
like, tier 3 and 4 whose main meaning is used only in some regions (Rodel:
"Bayern, Österreich"; see is_regional). The app only suggests words that are
neither unused nor marked; marked ones still count when typed. x lists the nouns the app
might suggest that Wiktionary has no entry for (names like Pollack, inflected
forms like Bankkonten): the word chain does not suggest them. a lists attested compounds: lower-case
words that are not in the word list but occur at least twice in the subtitle
corpus and split into known words (putzerfisch, sockenschublade). The app
accepts a compound missing from the word list only if it is attested, so
made-up ones like "planstatt" do not count. f maps the first part of
compounds to how often each linking element follows it in the word list
("kind": "er:336,es:33,s:26,:25" for Kinder|arzt, Kindes|wohl, Kinds|kopf,
Kind|bett), so the word chain can pick the usual reading: Kinder|stube, not
Kind + "erstube". v lists the attested compounds Wiktionary has an entry for
(putzerfisch), the only ones the word chain suggests. g lists the nouns of
three to five letters that end at least three Wiktionary compounds (topf,
fisch); a compound Wiktionary does not describe only continues with one of
them or with a longer noun (not Mus|tang, Pol|ster). m, e and l hold the word structure from Wiktionary: see
word_structure().
Next to each, public/words/<letter>.meanings.json maps the rare words the app
may show (tier 3, and tier 4 still in use) to one or two short meanings from
Wiktionary: {"quacksalber": ["abwertend: jemand, der …"]}. j lists the uncommon
words that are jargon (Anamnese, see is_jargon()): Zungenspitze leaves them out.
Words starting with Ä/Ö/Ü are filed under A/O/U.

Usage: python3 tools/build_words.py [--if-missing | --newest-dump]
  --if-missing   do nothing if public/words/ is already complete (used by `npm run dev`)
  --newest-dump  print the date of the newest finished Wiktionary dump (used by CI for its cache key)
"""

import hashlib
import os
import json
import math
import re
import sys
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

from wiktionary import morphology

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
BLOCKLIST = ROOT / "tools" / "blocklist.txt"
OUT = ROOT / "public" / "words"

WORDS = (
    "https://raw.githubusercontent.com/enz/german-wordlist/"
    "1071d87d9535b57b80ec076c699f2578a28ee9dc/words",
    "20095928ca70974fb5d86e44f10181cee16e2831b0d4b1a4ddd12c261aebc5e9",
)
DUMPS = "https://dumps.wikimedia.org/dewiktionary/"
# Wikimedia refuses requests with Python's default User-Agent.
USER_AGENT = "WordwakeWordBuild/1.0 (word list build script; python-urllib)"
DUMP_NAME = re.compile(r"^dewiktionary-(\d{8})-pages-articles\.xml\.bz2$")
FREQ = (
    "https://raw.githubusercontent.com/hermitdave/FrequencyWords/"
    "525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/de/de_full.txt",
    "a5fc13f4efaaf70fd9226d11295fd3cd4c2264852ee1fad22c0abaf64acec8dc",
)

VALID = re.compile(r"^[a-zäöüßA-ZÄÖÜ][a-zäöüß]+$")  # no hyphens, digits, ALLCAPS
FOLD = {"ä": "a", "ö": "o", "ü": "u"}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch(source: tuple[str, str], name: str) -> Path:
    url, checksum = source
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if not path.exists() or sha256(path) != checksum:
        print(f"downloading {url}")
        try:
            urllib.request.urlretrieve(url, path)
        except OSError as error:
            raise SystemExit(f"download failed for {url}: {error} (update the source in {__file__})")
        if sha256(path) != checksum:
            path.unlink()
            raise SystemExit(f"checksum mismatch for {url}")
    return path


def wiktionary_dump() -> Path:
    """The newest complete German Wiktionary dump, downloaded into tools/.cache/.

    Wikimedia publishes a new dump twice a month and keeps them for about a
    year, so the build follows the newest finished one and checks it against
    the SHA-1 that Wikimedia lists for it. WIKTIONARY_DUMP=20261201 pins a
    date. Without network access, the newest dump already in the cache is used.
    """
    CACHE.mkdir(parents=True, exist_ok=True)
    cached = sorted(p for p in CACHE.iterdir() if DUMP_NAME.match(p.name))
    try:
        url, sha1 = _newest_dump(os.environ.get("WIKTIONARY_DUMP"))
    except OSError as error:
        if cached:
            print(f"Wiktionary dumps not reachable ({error}), using {cached[-1].name}")
            return cached[-1]
        raise SystemExit(f"no Wiktionary dump: {DUMPS} not reachable ({error})")
    path = CACHE / url.rsplit("/", 1)[1]
    if not path.exists():
        print(f"downloading {url}")
        part = path.with_name(path.name + ".part")
        digest = hashlib.sha1()
        with _open(url, timeout=120) as response, part.open("wb") as f:
            for block in iter(lambda: response.read(1 << 20), b""):
                digest.update(block)
                f.write(block)
        if digest.hexdigest() != sha1:
            part.unlink()
            raise SystemExit(f"checksum mismatch for {url}")
        part.rename(path)
    # Older dumps and their extracts are no longer needed.
    for old in CACHE.iterdir():
        if old.name.startswith("dewiktionary-") and not old.name.startswith(path.name):
            old.unlink()
    return path


def _open(url: str, timeout: int = 30):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=timeout)


def _newest_dump(pinned: str | None) -> tuple[str, str]:
    """URL and SHA-1 of the newest dump whose pages-articles file is done."""
    with _open(DUMPS) as response:
        dates = sorted(set(re.findall(r'href="(\d{8})/"', response.read().decode())), reverse=True)
    for date in [pinned] if pinned else dates:
        try:
            with _open(f"{DUMPS}{date}/dumpstatus.json") as response:
                job = json.load(response)["jobs"]["articlesdump"]
        except (OSError, KeyError, ValueError):
            continue
        if job.get("status") != "done":
            continue  # still running
        name = f"dewiktionary-{date}-pages-articles.xml.bz2"
        if name in job.get("files", {}):
            info = job["files"][name]
            return f"https://dumps.wikimedia.org{info['url']}", info["sha1"]
    raise SystemExit(f"no finished Wiktionary dump found at {DUMPS}" + (f" for {pinned}" if pinned else ""))


def zipf_tiers(freq_path: Path) -> tuple[dict[str, int], set[str]]:
    """Rarity tier per word, and the words seen at least twice in the subtitles."""
    counts: dict[str, int] = {}
    total = 0
    with freq_path.open(encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) != 2:
                continue
            word, n = parts[0], int(parts[1])
            total += n
            if word not in counts:
                counts[word] = n
    tiers = {}
    for word, n in counts.items():
        zipf = math.log10(n / total * 1e9)  # occurrences per billion words, log scale
        if zipf >= 4.0:
            tiers[word] = 1
        elif zipf >= 3.0:
            tiers[word] = 2
        elif zipf >= 2.0:
            tiers[word] = 3
        # rarer than that: tier 4, same as not listed
    return tiers, {word for word, n in counts.items() if n >= 2}


def load_blocklist() -> tuple[set[str], tuple[str, ...]]:
    """Exact words and prefixes (entries ending in *) from tools/blocklist.txt."""
    exact, prefixes = set(), []
    for line in BLOCKLIST.read_text(encoding="utf-8").splitlines():
        entry = line.strip().lower()
        if not entry or entry.startswith("#"):
            continue
        if entry.endswith("*"):
            prefixes.append(entry[:-1])
        else:
            exact.add(entry)
    return exact, tuple(prefixes)


LINKS = ["", "s", "n", "en", "es", "e", "er"]
ATTESTED = re.compile(r"^[a-zäöüß]{6,}$")


def attested_compounds(
    words_path: Path,
    freq_path: Path,
    tiers: dict[str, int],
    profiles: dict[str, Counter],
    names: set[str],
    heads: Counter,
    listed: set[str],
) -> list[str]:
    """Compounds from the subtitle corpus (seen at least twice) that the
    vocabulary (listed) lacks but that split into known words: see
    compound_test()."""
    is_compound = compound_test(words_path, tiers, profiles, names, heads)
    out = []
    with freq_path.open(encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) != 2 or int(parts[1]) < 2:
                continue
            word = parts[0]
            if ATTESTED.match(word) and word not in listed and is_compound(word):
                out.append(word)
    return out


def compound_test(
    words_path: Path,
    tiers: dict[str, int],
    profiles: dict[str, Counter],
    names: set[str],
    heads: Counter,
):
    """Whether a lower-case word splits into a first part + a known noun.
    The first part is a noun in a usual form (Putzer|fisch, Socke|n|schublade,
    Sprach|kurs) or the stem of a common verb (Putz|lappen); names from films
    do not pass (Klinkhammer: "Klink-" is no usual form of Klinke, klinken is
    rare). A short noun at the end must end other compounds too (at least
    HEAD_MIN in Wiktionary): names and words run together end in anything
    (Mus|set, Mus|grave, Muss|jetzt), real compounds in nouns that form
    compounds. Long ones are compounds themselves and seldom end others
    (Männer|schlafzimmer). The parts come from the word list alone
    (words_path): the many rare nouns Wiktionary adds would split names and
    run-together words (Dahl|art, Fin|haut)."""
    with words_path.open(encoding="utf-8") as f:
        source = [line.strip() for line in f if line.strip()]
    known = {w.lower() for w in source}
    nouns = {w.lower() for w in source if w[0].isupper() and w not in names}
    # Adjectives (solar|aktien: solares, solarem) and stems of common verbs
    # (putz|lappen from putzen, liefer|kosten from liefern), but not any word
    # form: "klink" is common in the subtitles only as Colonel Klink.
    adjectives = {w for w in known if w[0].islower() and w + "es" in known and w + "em" in known}
    stems = {
        w[:-2] if w.endswith("en") else w[:-1]
        for w in known
        if w[0].islower() and w.endswith(("en", "ern", "eln")) and tiers.get(w, 4) <= 2
    }

    def first_part(head: str, link: str) -> bool:
        if head in nouns or (not link and (head in stems or head in adjectives)):
            return True
        # Without the final -e, only where that is usual: Sprach|kurs, Hilf|s|mittel.
        return head + "e" in nouns and link in ("", "s") and profiles.get(head, Counter())[link] >= 5

    def is_compound(word: str) -> bool:
        if word.capitalize() in names or word.endswith(NAME_ENDINGS):
            return False
        return any(
            splits(word, i, nouns, first_part, tiers) and (heads[word[i:]] >= HEAD_MIN or len(word) - i >= LONG_TAIL)
            for i in range(3, len(word) - 2)
        )

    return is_compound


# Suffixes that are also nouns: Wissen|schaft and Bäcker|ei are derivations,
# not compounds with Schaft or Ei.
SUFFIX_NOUNS = {"schaft", "ei", "lein", "chen", "tum", "ling"}

# How many Wiktionary compounds must end in a noun for subtitle-only words
# ending in it to count as compounds (Putzer|fisch: 60, Mus|set: 2).
HEAD_MIN = 3
# From this length on, the noun at the end is no chance match (Schlafzimmer).
LONG_TAIL = 8
# Shorter nouns end a word by chance (Mus|tang, Pol|ster) unless they end many
# compounds; the word chain checks this at run time (field g).
SHORT_HEAD = 6

# Endings of surnames and places (Feldmann, Graunberg, Goldstein): words with
# them that only the subtitles know are names of characters, not compounds.
NAME_ENDINGS = ("mann", "man", "berg", "burg", "stein", "dorf", "hausen", "ton", "son")


def splits(word: str, i: int, nouns: set[str], first_part, tiers: dict[str, int]) -> bool:
    """Whether word[i:] is a noun (of three letters only if everyday: Tisch|uhr)
    and word[:i] a first part."""
    tail = word[i:]
    if tail not in nouns or (len(tail) < 4 and tiers.get(tail, 4) > 1):
        return False
    front = word[:i]
    for link in LINKS:
        if link and not front.endswith(link):
            continue
        head = front[: len(front) - len(link)]
        if len(head) >= 3 and first_part(head, link):
            return True
    return False


UMLAUT_BACK = {"ä": "a", "ö": "o", "ü": "u"}


def linking_profiles(words_path: Path) -> dict[str, Counter]:
    """For each first part of a noun compound in the word list, how often each
    linking element follows it. A first part is a noun, a noun without its
    final -e (Sprach|test) or a noun with plural umlaut (Büch|er|regal)."""
    with words_path.open(encoding="utf-8") as f:
        source = [line.strip() for line in f if line.strip()]
    nouns = {w.lower() for w in source if w[0].isupper()}

    def is_head(h: str) -> bool:
        if h in nouns or h + "e" in nouns:
            return True
        for i in range(len(h) - 1, -1, -1):  # last vowel: umlaut back to a/o/u
            if h[i] in UMLAUT_BACK:
                return h[:i] + UMLAUT_BACK[h[i]] + h[i + 1 :] in nouns
            if h[i] in "aeiou":
                return False
        return False

    counts: dict[str, Counter] = defaultdict(Counter)
    for word in source:
        if not word[0].isupper() or len(word) < 7:
            continue
        lower = word.lower()
        seen = set()
        for i in range(3, len(lower) - 2):
            if lower[i:] not in nouns:
                continue
            front = lower[:i]
            for link in LINKS:
                if link and not front.endswith(link):
                    continue
                head = front[: len(front) - len(link)]
                if len(head) >= 3 and (head, link) not in seen and is_head(head):
                    seen.add((head, link))
                    counts[head][link] += 1
    return counts


def word_structure(words_path: Path, dump: Path) -> dict[str, dict[str, object]]:
    """Wiktionary's word structure for the words in the word list, by file letter:
    m = compound -> "first part|head" or derivation -> "<base", e = words that are
    no compounds (loanwords, place names, simple words: see simple_words()),
    l = inflected form -> its compound or loanword (Hausmännern -> hausmann)."""
    with words_path.open(encoding="utf-8") as f:
        source = [line.strip() for line in f if line.strip()]
    known = {w.lower() for w in source}
    nouns = {w.lower(): w for w in source if w[0].isupper()}
    data = morphology(dump)
    letter = lambda w: FOLD.get(w[0], w[0])
    out: dict = {"m": defaultdict(dict), "e": defaultdict(list), "l": defaultdict(dict)}
    # Words Wiktionary marks as rare, old or regional, with all their forms.
    rare = set(data["rare"])
    out["r"] = {form for form, lemma in data["forms"].items() if lemma in rare} | rare
    # Words whose main meaning is used only in some regions (Rodel: "Bayern, Österreich"),
    # with all their forms. Unlike "r", they count for uncommon words too (tier 3).
    regional = {title.lower() for title, meanings in data["meanings"].items() if is_regional(meanings)}
    out["regional"] = {form for form, lemma in data["forms"].items() if lemma in regional} | regional
    # Only names, with their genitive (Merkels), as spelled; not words that are
    # also names (Wagner: the noun's forms come from its own noun section).
    names = set(data["names"]) | {n + "s" for n in data["names"]}
    out["names"] = {n for n in names if n.lower() not in data["forms"] and n.lower() not in data["compounds"]}
    for lemma, (first, head) in sorted(data["compounds"].items()):
        if lemma in known:
            out["m"][letter(lemma)][lemma] = f"{first}|{head}"
    # How many Wiktionary compounds end in each noun: Fisch, Suppe and Topf often,
    # Set, Kies or Grave hardly ever. Inflected forms count for their lemma.
    heads = Counter(head.lower() for _, head in data["compounds"].values())
    heads += Counter({form: heads[lemma] for form, lemma in data["forms"].items() if heads[lemma]})
    out["heads"] = heads
    out["meanings"] = data["meanings"]
    out["classical"] = set(data["classical"])
    # Nouns Wiktionary has an entry for (Klinkenputzer, Putzerfisch), not names
    # from films or inflected forms (Ballsäle, Bankkonten).
    out["lemmas"] = (
        set(data["forms"].values()) | data["compounds"].keys() | data["derived"].keys() | set(data["loans"])
    )
    # Words another entry lists as formed from it, if their own entry (if any)
    # says nothing: Mussehe = Muss + Ehe (from "Muss"), not Mus + Sehe. The rest
    # must be a noun that ends compounds, maybe after a linking element; else it
    # is a derivation (Musiker from Musik, Liebelei from Liebe, not Liebe + Lei).
    described = data["compounds"].keys() | data["derived"].keys() | set(data["loans"])
    for word, base in sorted(data["formed"].items()):
        if word not in known or word in described:
            continue
        rest = word[len(base) :]
        for link in sorted(LINKS, key=len, reverse=True):
            head = rest[len(link) :]
            if (
                rest.startswith(link)
                and head in nouns
                and head not in SUFFIX_NOUNS
                and (heads[head] >= HEAD_MIN or len(head) >= LONG_TAIL)
            ):
                out["m"][letter(word)][word] = f"{base}|{nouns[head]}"
                break
    # A derivation is stored like a compound, with "<" for "formed from": "<Handwerk".
    for lemma, base in sorted(data["derived"].items()):
        # Not a nominalised verb pointing to itself (das Abbiegen <- abbiegen).
        if lemma in known and base.lower() != lemma:
            out["m"][letter(lemma)][lemma] = f"<{base}"
    # Derivations with -er from a noun Wiktionary has an entry for, where the
    # word's own entry says nothing: Mailänder from Mailand, not Mai + Länder.
    lemmas = out["lemmas"] | set(data["places"])
    for word in sorted(known):
        if (
            word in nouns
            and word.endswith("er")
            and word not in data["forms"]  # Kinder is the plural of Kind
            and word not in described
            and word not in out["m"][letter(word)]
        ):
            base = _er_base(word[:-2], lemmas)
            if base:
                out["m"][letter(word)][word] = f"<{base[0].upper() + base[1:]}"
    # Feminine forms, where the entry says nothing: Anwältin from Anwalt,
    # Kollegin from Kollege, Lehrerin from Lehrer (Wiktionary: "Movierung").
    for word in sorted(known):
        if (
            word in nouns
            and word.endswith("in")
            and word not in data["forms"]
            and word not in described
            and word not in out["m"][letter(word)]
        ):
            base = _feminine_base(word[:-2], nouns, out["lemmas"])
            if base:
                out["m"][letter(word)][word] = f"<{nouns[base]}"
    loans = {lemma for lemma in data["loans"] if lemma in known}
    out["verbs"] = set(data["verbs"])
    loans |= simple_words(data, known, nouns, heads, {w for d in out["m"].values() for w in d})
    for lemma in sorted(loans):
        out["e"][letter(lemma)].append(lemma)
    for form, lemma in sorted(data["forms"].items()):
        if form in known and form != lemma and (lemma in loans or lemma in out["m"][letter(lemma)]):
            out["l"][letter(form)][form] = lemma
    return out


def _er_base(stem: str, lemmas: set[str]) -> str | None:
    """The noun a word with -er comes from: mailänd -> mailand, berlin -> berlin."""
    # Not Hamm|er: short nouns end many words by chance.
    if len(stem) < 5:
        return None
    if stem in lemmas:
        return stem
    i = max(stem.rfind(u) for u in "äöü")
    if i >= 0:
        back = stem[:i] + UMLAUT_BACK[stem[i]] + stem[i + 1 :]
        if back in lemmas:
            return back
    return None


def _feminine_base(stem: str, nouns: dict[str, str], lemmas: set[str]) -> str | None:
    """The noun a feminine form is made from: anwält -> anwalt (not the plural
    Anwälte), kolleg -> kollege. A noun with an entry of its own: not Benz|in."""
    if len(stem) < 3:
        return None
    candidates = [stem, stem + "e"]
    i = max(stem.rfind(u) for u in "äöü")
    if i >= 0:
        candidates.insert(0, stem[:i] + UMLAUT_BACK[stem[i]] + stem[i + 1 :])
    return next((c for c in candidates if c in nouns and c in lemmas), None)


def simple_words(data: dict, known: set[str], nouns: dict[str, str], heads: Counter, structured: set[str]) -> set[str]:
    """Nouns in the word list that are no compounds, though Wiktionary does not
    say so in Herkunft:
      * place names: Mailand (Milano), Thailand (from the Thai),
      * nouns pronounced without secondary stress, which a compound has on its
        head (Haustür ˈhaʊ̯sˌtyːɐ̯), unless they split into a word and a noun that
        ends compounds anyway, as some transcriptions lack the mark (Raumstation):
        Polster ˈpɔlstɐ, Mustang ˈmʊstaŋ, Muschi,
      * nominalised verbs that end in no verb: Mutmaßen (mutmaßen: "maßen" is
        no verb), unlike Radfahren (fahren).
    Words whose structure is known (Wiktionary or the rules above) are left out."""
    verbs = set(data["verbs"])
    out = set()
    for word in known:
        if word not in nouns or word in structured or word in data["compounds"]:
            continue
        if word in data["places"]:
            out.add(word)
        elif word in data["flat"] and not _splits_into_compound(word, known, nouns, heads, data["forms"], verbs):
            out.add(word)
        elif data["derived"].get(word, "").lower() == word and not any(
            word[i:] in verbs and len(word[:i]) >= 3 for i in range(3, len(word) - 3)
        ):
            out.add(word)
    return out


def _splits_into_compound(
    word: str, known: set[str], nouns: dict[str, str], heads: Counter, forms: dict, verbs: set[str]
) -> bool:
    """Whether the word splits into a word (maybe with a linking element) and a
    noun that ends compounds (Raum|station), a long noun (Männer|schlafzimmer)
    or the stem of a verb (Haus|halt from halten)."""
    for i in range(3, len(word) - 2):
        tail = word[i:]
        if tail in SUFFIX_NOUNS:
            continue
        stem = tail + "en" in verbs or tail + "n" in verbs
        if not stem:
            if tail not in nouns and tail not in forms:
                continue
            lemma = forms.get(tail, tail)
            if heads[lemma] < HEAD_MIN and len(tail) < LONG_TAIL:
                continue
        front = word[:i]
        for link in LINKS:
            head = front[: len(front) - len(link)] if link else front
            if front.endswith(link) and len(head) >= 3 and (head in known or head + "en" in known or head + "n" in known):
                return True
    return False


def attested_structure(words: list[str], dump: Path, structure: dict) -> None:
    """Wiktionary's structure for attested compounds it has an entry for:
    Maisfarm = Mais + Farm is no word after "Mai"."""
    data = morphology(dump)
    for word in words:
        letter = FOLD.get(word[0], word[0])
        if word in data["compounds"]:
            first, head = data["compounds"][word]
            structure["m"][letter][word] = f"{first}|{head}"
        elif word in data["derived"] and data["derived"][word].lower() != word:
            structure["m"][letter][word] = f"<{data['derived'][word]}"
        elif word in data["loans"]:
            structure["e"][letter].append(word)


def with_wiktionary_nouns(words_path: Path, dump: Path) -> Path:
    """The word list plus every German noun Wiktionary has an entry for, with
    its forms: the word list lacks many everyday compounds (Rabattaktion,
    Sonntagsspaziergang, Glücksschwein). Names stay out, as in the word
    list. A noun the list only has in lower case replaces it if compounds end
    in it (die Schließe, besides "schließe" from schließen): see adds()."""
    merged = words_path.with_name(f"{words_path.stem}+wiktionary.txt")
    with words_path.open(encoding="utf-8") as f:
        source = [line.strip() for line in f if line.strip()]
    known = set(source)
    data = morphology(dump)
    # Not a word that is also a name (Anna, a coin; Tommy, a soldier; Maria,
    # plural of Mare): the subtitles count the name, so it would seem common.
    proper = set(data["proper"])
    lower = {w.lower() for w in known}
    converted = set(data["converted"]) | set(data["verbs"])
    heads = Counter(head.lower() for _, head in data["compounds"].values())

    def adds(noun: str) -> bool:
        if not noun[:1].isupper() or noun in known or noun in proper:
            return False
        key = noun.lower()
        if key not in lower:
            return True
        # The list has it in lower case only: the noun replaces that spelling
        # where compounds end in it (Buch|schließe -> Schließe, Wein|lese ->
        # Lese), not where the lower-case word comes first (werden, gegen,
        # klicken, der Gebildete).
        lemma = data["forms"].get(key, key)
        return heads[lemma] > 0 and lemma not in converted and key not in converted

    extra = sorted({n for n in data["nouns"] if adds(n)})
    merged.write_text("\n".join(source + extra) + "\n", encoding="utf-8")
    print(f"{len(extra)} nouns from Wiktionary added to the word list")
    return merged


# Fields whose uncommon words are mostly jargon: a Zungenspitze puzzle should be
# a word one once knew, not one only doctors and chemists know (Anamnese).
JARGON_FIELDS = {
    "Medizin", "Anatomie", "Pathologie", "Physiologie", "Chemie", "Biochemie", "Pharmazie", "Pharmakologie",
    "Mikrobiologie", "Genetik", "Immunologie", "Neurologie", "Kardiologie", "Dermatologie", "Onkologie",
    "Psychiatrie", "Mineralogie", "Kristallographie", "fachsprachlich",
}
# Endings of medical terms, for those whose Herkunft names no language (Amyloidose).
JARGON_ENDING = re.compile(r"(ose|itis|ämie|om|ektomie|pathie|algie|urie|plegie)$")


# Regions a meaning can be labelled with: the word is not used everywhere (Rodel:
# "Bayern, Österreich"; Semmel, Bussi, Kassa, Töff).
REGION = re.compile(
    r"\b(regional|landschaftlich|mundartlich|dialektal"
    r"|(?:nord|süd|mittel|ost|west|nordost|nordwest|südost|südwest|ostmittel|westmittel|nieder|ober)deutsch"
    r"|(?:Nord|Süd|Mittel|Ost|West|Südwest|Nordost)deutschland"
    r"|Österreich|(?:ost|west)?österreichisch|(?:West|Ost)österreich|Schweiz|schweizerisch"
    r"|Bayern|bay(?:e)?risch|bairisch|schwäbisch|alemannisch|fränkisch|badisch|pfälzisch|hessisch"
    r"|(?:ober)?sächsisch|thüringisch|berlinisch|Berlin|rheinisch|Rheinland|westfälisch|erzgebirgisch"
    r"|Südtirol|Liechtenstein|Luxemburg|Belgien|Elsass|Namibia|Ruhrgebiet|Tirol|Wien|wienerisch|Vorarlberg"
    r"|Kärnten|Steiermark|Schwaben|Franken|Sachsen|Hamburg|hamburgisch|Ostfriesland|ostfriesisch"
    r"|schlesisch|ostpreußisch|kölsch|Köln)\b"
)
# But not where the label says the word is also, or mostly, used elsewhere:
# "besonders süddeutsch" (Knödel, Eck), "Deutschland, Schweiz" (Aubergine),
# "tendenziell mehr mittel- und süddeutsch" (Zehe), "sonst veraltet".
WIDELY = re.compile(
    r"\b(besonders|vor allem|vorwiegend|überwiegend|hauptsächlich|meist|tendenziell|mehr|überregional"
    r"|auch|sonst|außer|außerhalb|nicht|Deutschland|bundesdeutsch|gemeindeutsch|allgemein|standardsprachlich)\b"
)


def is_regional(meanings: list[str]) -> bool:
    """A word whose main meaning is labelled with regions only: Rodel ("Bayern,
    Österreich"), Semmel; not Knödel ("besonders süddeutsch") or Aubergine."""
    label = re.match(r"([^:]{1,90}):", meanings[0]) if meanings else None
    return bool(label and REGION.search(label.group(1)) and not WIDELY.search(label.group(1)))


def is_jargon(word: str, meanings: list[str], classical: set[str]) -> bool:
    """An uncommon word whose main meaning is labelled with a jargon field, of Greek or
    Latin origin or with a medical ending: Anamnese, Amyloidose; not Verstauchung."""
    label = re.match(r"([^:]{2,60}): ", meanings[0])
    fields = set(label.group(1).split(", ")) if label else set()
    return bool(fields & JARGON_FIELDS) and (word in classical or bool(JARGON_ENDING.search(word.lower())))


def main() -> None:
    if "--newest-dump" in sys.argv[1:]:
        url, _ = _newest_dump(os.environ.get("WIKTIONARY_DUMP"))
        print(DUMP_NAME.match(url.rsplit("/", 1)[1]).group(1))
        return
    if "--if-missing" in sys.argv[1:] and all(
        (OUT / f"{c}.json").exists() and (OUT / f"{c}.meanings.json").exists() for c in "abcdefghijklmnopqrstuvwxyz"
    ):
        return
    wordlist_path = fetch(WORDS, "german-wordlist.txt")
    words_path = with_wiktionary_nouns(wordlist_path, wiktionary_dump())
    freq_path = fetch(FREQ, "de_full.txt")
    tiers, in_subtitles = zipf_tiers(freq_path)
    blocked_exact, blocked_prefixes = load_blocklist()
    structure = word_structure(words_path, wiktionary_dump())
    names = structure["names"]
    raw_profiles = linking_profiles(words_path)
    profiles: dict[str, dict[str, str]] = defaultdict(dict)
    for head, counter in raw_profiles.items():
        common = [(link, n) for link, n in counter.most_common() if n >= 2]
        if common:
            profiles[FOLD.get(head[0], head[0])][head] = ",".join(f"{link}:{n}" for link, n in common)
    attested: dict[str, list[str]] = defaultdict(list)
    with words_path.open(encoding="utf-8") as f:
        listed = {line.strip().lower() for line in f if line.strip()}
    for word in attested_compounds(wordlist_path, freq_path, tiers, raw_profiles, names, structure["heads"], listed):
        attested[FOLD.get(word[0], word[0])].append(word)
    attested_structure([w for ws in attested.values() for w in ws], wiktionary_dump(), structure)
    # Nouns only Wiktionary has (not the word list): their count in the
    # subtitles is theirs only if they are visibly German compounds, by
    # Wiktionary (Apfel|kuchen) or by their parts (Riesen|fehler). Otherwise it
    # is mostly that of an English word or a name spelled alike (Over, Prison,
    # Lloyd): such words count when typed, but are rare for the app.
    with wordlist_path.open(encoding="utf-8") as f:
        in_wordlist = {line.strip().lower() for line in f if line.strip()}
    is_compound = compound_test(wordlist_path, tiers, raw_profiles, names, structure["heads"])
    for key in listed - in_wordlist:
        lemma = structure["l"][FOLD.get(key[0], key[0])].get(key, key)
        if (key in tiers or key in in_subtitles) and lemma not in structure["m"][FOLD.get(lemma[0], lemma[0])] and not is_compound(key):
            tiers.pop(key, None)
            in_subtitles.discard(key)

    lemmas = structure["lemmas"]
    # Nouns that end compounds, for the word chain's reading of words Wiktionary
    # does not describe: Mus|topf (Topf ends 34), not Mus|tang (2) or Pol|ster (0).
    productive: dict[str, list[str]] = defaultdict(list)
    # Also nouns that are a verb stem: Haus|halt (halten), Kurz|schluss is long anyway.
    verb_stems = {v[:-2] for v in structure["verbs"] if v.endswith("en")} | {
        v[:-1] for v in structure["verbs"] if v.endswith(("ern", "eln"))
    }
    for head in lemmas:
        if 3 <= len(head) < SHORT_HEAD and (structure["heads"][head] >= HEAD_MIN or head in verb_stems):
            productive[FOLD.get(head[0], head[0])].append(head)

    buckets: dict[str, dict[str, int]] = defaultdict(dict)
    with words_path.open(encoding="utf-8") as f:
        for line in f:
            word = line.strip()
            if len(word) < 3 or not VALID.match(word):
                continue
            key = word.lower()
            first = FOLD.get(key[0], key[0])
            # Names are no words for these games: Merkel, Pablo.
            if first == "ß" or word in names:
                continue
            buckets[first].setdefault(word, tiers.get(key, 4))

    OUT.mkdir(parents=True, exist_ok=True)
    for letter in sorted(buckets):
        # Keep one spelling per lower-case form ("Essen"/"essen"): the capitalised
        # one, which sorts first among equal lower-case keys.
        seen = set()
        words, tier_str, hidden, in_use, rare, unlisted = [], [], [], [], [], []
        meanings: dict[str, list[str]] = {}
        technical = []
        for word in sorted(buckets[letter], key=lambda w: (w.lower(), w)):
            key = word.lower()
            if key in seen:
                continue
            seen.add(key)
            if key in blocked_exact or key.startswith(blocked_prefixes):
                hidden.append(len(words))
            if buckets[letter][word] == 4 and key in in_subtitles:
                in_use.append(len(words))
            # Only for rare words: a common one is a fine suggestion even if one of its
            # meanings is marked (Herde, Willen). Regional ones (Rodel) from tier 3 on:
            # everyday and common words are known everywhere (Brötchen, Metzger).
            tier = buckets[letter][word]
            marked = (tier == 4 and key in structure["r"]) or (tier >= 3 and key in structure["regional"])
            if marked:
                rare.append(len(words))
            # Nouns the app might suggest, but that Wiktionary has no entry for.
            if word[0].isupper() and (buckets[letter][word] <= 3 or key in in_subtitles) and key not in lemmas:
                unlisted.append(len(words))
            # Rare words the app may show get their meaning (Quacksalber), common ones
            # do not need it. Inflected forms find theirs through their lemma (l).
            suggestible = (
                key not in blocked_exact
                and not key.startswith(blocked_prefixes)
                and not marked
                and (tier == 3 or (tier == 4 and key in in_subtitles))
            )
            if suggestible and word in structure["meanings"]:
                meanings[key] = structure["meanings"][word]
                if tier == 3 and is_jargon(word, structure["meanings"][word], structure["classical"]):
                    technical.append(len(words))
            words.append(word)
            tier_str.append(str(buckets[letter][word]))
        data = {
            "w": words,
            "t": "".join(tier_str),
            "h": hidden,
            "s": in_use,
            "r": rare,
            "x": unlisted,
            "a": sorted(attested[letter]),
            "v": sorted(w for w in attested[letter] if w in lemmas),
            "g": sorted(productive[letter]),
            "f": dict(sorted(profiles[letter].items())),
            "m": structure["m"][letter],
            "e": sorted(structure["e"][letter]),
            "l": structure["l"][letter],
            "j": technical,
        }
        (OUT / f"{letter}.json").write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        # Separate from the words: loaded only after a round that needs it.
        (OUT / f"{letter}.meanings.json").write_text(
            json.dumps(meanings, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        hist = {t: tier_str.count(t) for t in "1234"}
        print(
            f"{letter}: {len(words):6d} words  tiers {hist}  hidden {len(hidden)}"
            f"  attested {len(attested[letter])}  compounds {len(structure['m'][letter])}  meanings {len(meanings)}"
        )


if __name__ == "__main__":
    main()
