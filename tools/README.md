# tools

`build-hero.js` bundles `src/hero/hero.src.js` with three.js into `src/hero/hero.js` (needs `npm install --prefix tools` once;
the output is committed).

## update-stats.js

Builds the usage statistics, one file per regulation (`src/stats/m-c.js`, ...), each with two parts counted apart:

| part | source | what is read |
|---|---|---|
| `online` | [Limitless TCG](https://docs.limitlesstcg.com/developer) public API | VGC tournaments with 50+ players whose format is the regulation, plus those listed in `online-events.json`: their details and the team lists of the standings |
| `ladder` | [Smogon's usage statistics](https://www.smogon.com/stats/) of Pokémon Showdown | for every month of the regulation, the detailed ("chaos") file of its best-of-one VGC format, rating cutoff 1630 |

    node tools/update-stats.js                 # every regulation still open (network, see below)
    node tools/update-stats.js --reg M-C       # one regulation, even if its file is final
    node tools/update-stats.js --players 25    # also count smaller tournaments
    node tools/update-stats.js --cached        # rebuild from tools/.cache, no request
    npm run build                              # then rebuild the app

- **Which regulation:** the sources say it: the format of an online tournament, the name of the Showdown format.
  `tools/online-events.json` counts an online tournament for a regulation although its format says otherwise (`add`), or skips it (`skip`).
  When Limitless still gives the previous format to a new regulation's tournaments (`previous` in `src/regs.js`), those dated after its first day
  count for the new one, unless the title names only the old one.
- **Which tournaments:** the log shows how many tournaments each minimum size would keep.
- **Which months:** those of the regulation that have ended; its last month only if the regulation was played for at least 7 days of it.
- **Weighted counts:** the ladder counts are weighted by rating, so `teams` in that part is not a number of real teams; `battles` is real.
- **To check by hand:** the log shows how the teams of the tournaments added by hand compare with the others, and points out
  tournaments with unusual teams or with rules in their title, which the data does not declare. They stay counted unless skipped.
- **Left out, and listed in the log:** events with banned cards or special rules, played in person, with an unrecognised
  format or date, or with more than 5% of Pokémon or items that `src/data.js` does not know. Events with fewer unknown
  ones are counted without them and listed as flagged. A ladder month with more than 5% of unknown Pokémon stops the ladder part.
- **Open and final:** a regulation is collected from its start. The first complete run five days or more after its end that has every
  ladder month marks the file `final`, and later runs do not touch it.
- **Safety:** a part with fewer than 200 tournament teams or 10,000 ladder battles is not written; a part much smaller than the
  stored one, missing a stored month, or built while many requests failed, does not replace it (`--force` accepts it).
- **Pace:** Limitless allows about 50 requests in 5 minutes, so the script waits 6.5 s between them (2 s for Smogon). The first run of a
  regulation takes up to an hour; later runs only ask for new events and months.
- Only counts are written, and the cache keeps team lists without names or other data about players.

**A new regulation:** add it to `src/regs.js`; once `src/data.js` covers its Pokémon and items, set `collect:true`.

## build-data.js: the game data

Rewrites `src/data.js` from the `champions` mod of Pokémon Showdown. It needs a copy of Showdown (nothing is installed or run from it:
each table is read on its own) and Node 22.13 or later.

    git clone --depth 1 https://github.com/smogon/pokemon-showdown ../pokemon-showdown
    node tools/build-data.js --ps ../pokemon-showdown            # only list what would change
    node tools/build-data.js --ps ../pokemon-showdown --write    # and write src/data.js

When a new regulation adds Pokémon: wait until Showdown has it, read the list of differences, then check by hand
- new moves with their own damage rule (the script names them): support them in `src/engine.js` or add them to `UNSUPPORTED`;
- new abilities and items: whether `src/engine.js` must apply them, and their Italian texts if the interface names them;
- `node tools/build-sprites.js` for the pictures; then `collect:true` in `src/regs.js`, `npm run build`, `npm run test:full`.
