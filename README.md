# PERFECT

A personal daily newspaper. Chile first, the world close behind.

Each evening at 20:05 a scheduled run researches the news, writes `drafts/incoming.json` and runs
`python3 scripts/publish.py`, which validates it and writes the day's edition into `editions/`.
Arthur then commits and pushes the folder; GitHub Pages redeploys on every push.
`index.html` renders the front page and ten section pages from those files. Open it straight from disk
or serve it from GitHub Pages.

Editions are kept from Monday to Sunday. The first edition of a new week blanks the seven weekday
slots and starts over, so the folder never grows.

Sections: Technology (B), AI (C), Economics (D), Finance (E), Health (F), Geopolitics (G),
Science (H), Jobs (I), Culture (J), Fun Facts (K). The front page is A.

Editorial rules and the edition schema are in `CLAUDE.md`.

## GitHub Pages

Create a repository, push this folder, and enable Pages with "GitHub Actions" as the source.
`.github/workflows/deploy.yml` publishes the site on every push. Note that git history keeps every
edition ever pushed, even though the site only shows the current week.

Fonts (Playfair Display, Source Serif 4, IBM Plex Sans, Caveat) are self-hosted under the SIL Open Font License; the hand-drawn figures use rough.js (MIT).
