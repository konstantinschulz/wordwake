#!/usr/bin/env python3
"""Build the per-letter word files in public/words/ from two open sources.

Sources (downloaded on demand into tools/.cache/, pinned to fixed commits and
checked against SHA-256 sums, so every build produces the same word files):
  * enz/german-wordlist (CC0): which words are valid, with correct capitalisation.
  * hermitdave/FrequencyWords, de_full 2018 (CC BY-SA 4.0): how common a word is.

public/words/ is not tracked in git: `npm run build` runs this script first.
To update a source, change its commit and checksum below.

Output: public/words/<letter>.json for a..z, each
  {"w": ["Abend", ...], "t": "1243...", "h": [17, 942, ...]}
where t[i] is the rarity tier of w[i]:
  1 = everyday, 2 = common, 3 = uncommon, 4 = rare / not in the frequency list,
h lists the indices of words on tools/blocklist.txt (valid when typed, but
never shown by the app on its own), and a lists attested compounds: lower-case
words that are not in the word list but occur at least twice in the subtitle
corpus and split into known words (putzerfisch, sockenschublade). The app
accepts a compound missing from the word list only if it is attested, so
made-up ones like "planstatt" do not count. f maps the first part of
compounds to how often each linking element follows it in the word list
("kind": "er:336,es:33,s:26,:25" for Kinder|arzt, Kindes|wohl, Kinds|kopf,
Kind|bett), so the word chain can pick the usual reading: Kinder|stube, not
Kind + "erstube".
Words starting with Ä/Ö/Ü are filed under A/O/U.

Usage: python3 tools/build_words.py [--if-missing]
  --if-missing  do nothing if public/words/ is already complete (used by `npm run dev`)
"""

import hashlib
import json
import math
import re
import sys
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
BLOCKLIST = ROOT / "tools" / "blocklist.txt"
OUT = ROOT / "public" / "words"

WORDS = (
    "https://raw.githubusercontent.com/enz/german-wordlist/"
    "1071d87d9535b57b80ec076c699f2578a28ee9dc/words",
    "20095928ca70974fb5d86e44f10181cee16e2831b0d4b1a4ddd12c261aebc5e9",
)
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
        urllib.request.urlretrieve(url, path)
        if sha256(path) != checksum:
            path.unlink()
            raise SystemExit(f"checksum mismatch for {url}")
    return path


def zipf_tiers(freq_path: Path) -> dict[str, int]:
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
    return tiers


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


def attested_compounds(words_path: Path, freq_path: Path) -> list[str]:
    """Compounds from the subtitle corpus (seen at least twice) that the word
    list lacks but that split into a known word + a known noun."""
    with words_path.open(encoding="utf-8") as f:
        source = [line.strip() for line in f if line.strip()]
    known = {w.lower() for w in source}
    nouns = {w.lower() for w in source if w[0].isupper()}
    out = []
    with freq_path.open(encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) != 2 or int(parts[1]) < 2:
                continue
            word = parts[0]
            if not ATTESTED.match(word) or word in known:
                continue
            if any(splits(word, i, known, nouns) for i in range(3, len(word) - 2)):
                out.append(word)
    return out


def splits(word: str, i: int, known: set[str], nouns: set[str]) -> bool:
    if word[i:] not in nouns:
        return False
    front = word[:i]
    for link in LINKS:
        if link and not front.endswith(link):
            continue
        head = front[: len(front) - len(link)]
        if len(head) >= 3 and head in known:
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


def main() -> None:
    if "--if-missing" in sys.argv[1:] and all(
        (OUT / f"{c}.json").exists() for c in "abcdefghijklmnopqrstuvwxyz"
    ):
        return
    words_path = fetch(WORDS, "german-wordlist.txt")
    freq_path = fetch(FREQ, "de_full.txt")
    tiers = zipf_tiers(freq_path)
    blocked_exact, blocked_prefixes = load_blocklist()
    profiles: dict[str, dict[str, str]] = defaultdict(dict)
    for head, counter in linking_profiles(words_path).items():
        common = [(link, n) for link, n in counter.most_common() if n >= 2]
        if common:
            profiles[FOLD.get(head[0], head[0])][head] = ",".join(f"{link}:{n}" for link, n in common)
    attested: dict[str, list[str]] = defaultdict(list)
    for word in attested_compounds(words_path, freq_path):
        attested[FOLD.get(word[0], word[0])].append(word)

    buckets: dict[str, dict[str, int]] = defaultdict(dict)
    with words_path.open(encoding="utf-8") as f:
        for line in f:
            word = line.strip()
            if len(word) < 3 or not VALID.match(word):
                continue
            key = word.lower()
            first = FOLD.get(key[0], key[0])
            if first == "ß":
                continue
            buckets[first].setdefault(word, tiers.get(key, 4))

    OUT.mkdir(parents=True, exist_ok=True)
    for letter in sorted(buckets):
        # Keep one spelling per lower-case form ("Essen"/"essen"): the capitalised
        # one, which sorts first among equal lower-case keys.
        seen = set()
        words, tier_str, hidden = [], [], []
        for word in sorted(buckets[letter], key=lambda w: (w.lower(), w)):
            key = word.lower()
            if key in seen:
                continue
            seen.add(key)
            if key in blocked_exact or key.startswith(blocked_prefixes):
                hidden.append(len(words))
            words.append(word)
            tier_str.append(str(buckets[letter][word]))
        data = {
            "w": words,
            "t": "".join(tier_str),
            "h": hidden,
            "a": sorted(attested[letter]),
            "f": dict(sorted(profiles[letter].items())),
        }
        (OUT / f"{letter}.json").write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        hist = {t: tier_str.count(t) for t in "1234"}
        print(
            f"{letter}: {len(words):6d} words  tiers {hist}  hidden {len(hidden)}"
            f"  attested {len(attested[letter])}"
        )


if __name__ == "__main__":
    main()
