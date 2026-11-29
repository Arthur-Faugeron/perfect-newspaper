#!/usr/bin/env python3
"""
Publish one day's edition of PERFECT.

    python3 scripts/publish.py                  # reads drafts/incoming.json
    python3 scripts/publish.py path/to/day.json
    python3 scripts/publish.py --check          # validate only, write nothing

What it does
  1. Validates the edition (ten sections, at least five hotlines each, markets).
  2. Works out the ISO week. If the week changed since the last edition
     (normally on Monday), it resets the week: every weekday slot file is
     blanked and the manifest starts over. Nothing is deleted, files are only
     overwritten, so storage stays at seven small slot files forever.
  3. Writes editions/<weekday>.js and refreshes editions/manifest.js.

The site reads .js files (not .json) so index.html also works when opened
straight from disk, without a local server.

No dependencies beyond the standard library.
"""

import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EDITIONS = ROOT / "editions"
MANIFEST_JSON = EDITIONS / "manifest.json"
MANIFEST_JS = EDITIONS / "manifest.js"
DEFAULT_INPUT = ROOT / "drafts" / "incoming.json"

SLOTS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
SECTION_IDS = ["technology", "ai", "economics", "finance", "health",
               "geopolitics", "science", "jobs", "culture", "funfacts"]
MIN_HOTLINES = 5
FORBIDDEN = ["\u00a7", "\u00b7", "\u2192", "\u2190", "\u2022"]  # section sign, middle dot, arrows, bullet
FIRST_YEAR = 2026  # Vol. I

# News must be recent. Older items are allowed only as context for the day's story.
MAX_AGE_DAYS = 3        # beyond this the item counts as "context"
HARD_MAX_AGE_DAYS = 25  # beyond this the edition is refused
MAX_CONTEXT_ITEMS = 2   # per section

# Aggregators, content farms, blogs and other weak sources. Use the original outlet.
BLOCKED_DOMAINS = [
    "kiosknews.app", "finscans.com", "discoveryalert.com", "wisevoter.com", "piqmarkets.com",
    "urgent.news", "stockanalysis.com", "techenclave.com", "substack.com", "medium.com", "dev.to",
    "prensa-latina.cu", "dropsitenews.com", "meteored.cl", "fmdos.cl", "chocale.cl", "riotimesonline.com",
    "tunota.com", "letsdatascience.com", "unite.ai", "devdiscourse.com", "cryptobriefing.com",
    "fourweekmba.com", "tekedia.com", "n8nlab.io", "pasqualepillitteri.it", "sovereignmagazine.com",
    "thesiliconreview.com", "itechpost.com", "blockonomi.com", "techi.com", "streamlinefeed.co.ke",
    "dlcompare.com", "jawapos.com", "comicbasics.com", "boxofficewatch.com", "aol.com", "msn.com",
    "yahoo.com", "news.google.com", "theneuron.ai", "marketingprofs.com", "investinglive.com", "babypips.com",
]

# Subscription outlets. Welcome as sources, but every story also needs a free one so the reader can check it.
PAYWALLED_DOMAINS = [
    "ft.com", "wsj.com", "washingtonpost.com", "nytimes.com", "bloomberg.com", "economist.com",
    "theinformation.com", "barrons.com", "nikkei.com", "df.cl", "elmercurio.com", "theatlantic.com",
    "newyorker.com", "lemonde.fr", "lesechos.fr", "handelsblatt.com", "telegraph.co.uk", "thetimes.co.uk",
]
MIN_SOURCES = 2  # distinct outlets per story (fun facts need one)


def host_of(url):
    url = str(url or "")
    return url.split("/")[2].lower() if url.startswith(("http://", "https://")) and url.count("/") >= 2 else ""


def domain_match(host, domains):
    return any(host == d or host.endswith("." + d) for d in domains)


def fail(msg):
    print(f"publish: {msg}", file=sys.stderr)
    sys.exit(1)


def validate(ed):
    errors = []
    try:
        date = dt.date.fromisoformat(ed.get("date", ""))
    except ValueError:
        errors.append("date must be YYYY-MM-DD")
        date = None

    markets = ed.get("markets", [])
    if not isinstance(markets, list) or len(markets) < 4:
        errors.append("markets needs at least 4 entries")
    for m in markets:
        for k in ("group", "label", "value"):
            if not m.get(k):
                errors.append(f"market entry missing '{k}': {m}")
        if m.get("group") not in ("chile", "world"):
            errors.append(f"market group must be chile or world: {m.get('label')}")

    sections = ed.get("sections", [])
    ids = [s.get("id") for s in sections]
    missing = [i for i in SECTION_IDS if i not in ids]
    unknown = [i for i in ids if i not in SECTION_IDS]
    if missing:
        errors.append(f"missing sections: {', '.join(missing)}")
    if unknown:
        errors.append(f"unknown sections: {', '.join(map(str, unknown))}")
    for s in sections:
        sid = s.get("id")
        if not s.get("headline"):
            errors.append(f"{sid}: section headline missing")
        if not isinstance(s.get("weight"), int) or not 1 <= s["weight"] <= 5:
            errors.append(f"{sid}: weight must be an integer 1 to 5")
        hl = s.get("hotlines", [])
        if len(hl) < MIN_HOTLINES:
            errors.append(f"{sid}: {len(hl)} hotlines, need at least {MIN_HOTLINES}")
        context = 0
        for i, h in enumerate(hl):
            tag = f"{sid} #{i + 1}"
            for k in ("headline", "summary"):
                if not h.get(k):
                    errors.append(f"{tag}: '{k}' missing")
            srcs = h.get("sources")
            if not isinstance(srcs, list) or not srcs:
                errors.append(f"{tag}: 'sources' must be a list of {{name, url}}, one entry per outlet")
                srcs = []
            hosts = []
            for j, src in enumerate(srcs):
                host = host_of(src.get("url"))
                if not src.get("name") or not host:
                    errors.append(f"{tag} source {j + 1}: needs a name and an http(s) url")
                    continue
                if domain_match(host, BLOCKED_DOMAINS):
                    errors.append(f"{tag}: {host} is not an acceptable source, use the original outlet")
                src["paywall"] = domain_match(host, PAYWALLED_DOMAINS)
                hosts.append(host[4:] if host.startswith("www.") else host)
            need = 1 if sid == "funfacts" else MIN_SOURCES
            if len(set(hosts)) < need:
                errors.append(f"{tag}: compiled from {len(set(hosts))} outlet(s), need at least {need} different ones")
            if hosts and all(domain_match(x, PAYWALLED_DOMAINS) for x in hosts):
                errors.append(f"{tag}: every source is behind a paywall, add a free one that confirms the story")
            # the single-source fields of the first editions are no longer used
            h.pop("source", None)
            h.pop("url", None)
            if sid != "funfacts" and date:
                try:
                    pub = dt.date.fromisoformat(h.get("published", ""))
                except ValueError:
                    errors.append(f"{tag}: 'published' must be YYYY-MM-DD")
                    pub = None
                if pub:
                    age = (date - pub).days
                    if age < 0:
                        errors.append(f"{tag}: published after the edition date")
                    elif age > HARD_MAX_AGE_DAYS:
                        errors.append(f"{tag}: {age} days old, too old for the paper")
                    elif age > MAX_AGE_DAYS:
                        context += 1
            fig = h.get("figure")
            if fig:
                if fig.get("type") not in ("line", "bar"):
                    errors.append(f"{tag}: figure type must be line or bar")
                elif fig["type"] == "line" and not (fig.get("series") and fig["series"][0].get("points")):
                    errors.append(f"{tag}: line figure needs series[0].points")
                elif fig["type"] == "bar" and not fig.get("bars"):
                    errors.append(f"{tag}: bar figure needs bars")
                if not fig.get("title") or not fig.get("source"):
                    errors.append(f"{tag}: figure needs a title and a source")
        if context > MAX_CONTEXT_ITEMS:
            errors.append(f"{sid}: {context} items older than {MAX_AGE_DAYS} days, at most {MAX_CONTEXT_ITEMS} allowed as context")

    nfig = sum(1 for s in sections for h in s.get("hotlines", []) if h.get("figure"))
    if nfig > 4:
        errors.append(f"{nfig} figures, keep it to 4 at most per edition")

    blob = json.dumps(ed, ensure_ascii=False)
    for ch in FORBIDDEN:
        if ch in blob:
            errors.append(f"forbidden character U+{ord(ch):04X} found, rewrite without it")
    return date, errors


def js_wrap(var_line):
    return "/* Generated by scripts/publish.py. Do not edit by hand. */\n" + var_line + "\n"


def write_manifest(man):
    MANIFEST_JSON.write_text(json.dumps(man, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    MANIFEST_JS.write_text(js_wrap("window.PERFECT_MANIFEST = " + json.dumps(man, ensure_ascii=False) + ";"),
                           encoding="utf-8")


def main(argv):
    check_only = "--check" in argv
    args = [a for a in argv if not a.startswith("--")]
    src = Path(args[0]) if args else DEFAULT_INPUT
    if not src.exists():
        fail(f"input not found: {src}")
    try:
        ed = json.loads(src.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        fail(f"invalid JSON in {src}: {e}")

    date, errors = validate(ed)
    if errors:
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        fail(f"{len(errors)} problem(s), nothing written")
    if check_only:
        print(f"publish: {src.name} is valid for {date.isoformat()}")
        return

    EDITIONS.mkdir(exist_ok=True)
    iso_year, iso_week, iso_day = date.isocalendar()
    week_start = date - dt.timedelta(days=iso_day - 1)
    slot = SLOTS[iso_day - 1]

    man = {"issue_counter": 0, "week_start": None, "editions": []}
    if MANIFEST_JSON.exists():
        man.update(json.loads(MANIFEST_JSON.read_text(encoding="utf-8")))

    if man.get("week_start") != week_start.isoformat():
        # New week: blank every slot and start the list over.
        for s in SLOTS:
            (EDITIONS / f"{s}.js").write_text(js_wrap("/* empty slot, waiting for this week's edition */"),
                                              encoding="utf-8")
        man["week_start"] = week_start.isoformat()
        man["editions"] = []
        print(f"publish: new week starting {week_start.isoformat()}, previous week cleared")

    existing = next((e for e in man["editions"] if e["date"] == date.isoformat()), None)
    if existing:
        number = existing["number"]
    else:
        man["issue_counter"] = int(man.get("issue_counter", 0)) + 1
        number = man["issue_counter"]

    ed["number"] = number
    ed["volume"] = date.year - FIRST_YEAR + 1
    ed["slot"] = slot
    ed["published_at"] = dt.datetime.now().replace(microsecond=0).isoformat()

    (EDITIONS / f"{slot}.js").write_text(
        js_wrap("window.PERFECT_EDITIONS = window.PERFECT_EDITIONS || {};\n"
                f"window.PERFECT_EDITIONS[{json.dumps(date.isoformat())}] = "
                + json.dumps(ed, ensure_ascii=False) + ";"),
        encoding="utf-8")

    entry = {"date": date.isoformat(), "slot": slot, "number": number, "published_at": ed["published_at"],
             "file": f"editions/{slot}.js",
             "lead": max(ed["sections"], key=lambda s: s["weight"])["headline"]}
    man["editions"] = [e for e in man["editions"] if e["date"] != date.isoformat()] + [entry]
    man["editions"].sort(key=lambda e: e["date"])
    man["latest"] = man["editions"][-1]["date"]
    write_manifest(man)

    n = sum(len(s["hotlines"]) for s in ed["sections"])
    print(f"publish: No. {number} for {date.isoformat()} written to editions/{slot}.js ({n} hotlines)")


if __name__ == "__main__":
    main(sys.argv[1:])
