# AGENTS.md

Working notes for anyone (human or AI agent) changing this repository. The README is for users; this file is for
people who edit the code. Facts below were checked against the repo and GitHub on 2026-11-19; if something here no
longer matches the code, fix this file in the same commit.

## What this is

EVSmith: a Stat Point spread optimizer for **Pokémon Champions** (level 50, doubles, VGC). You state what your
Pokémon must survive, KO and outspeed; it finds the 66-point spread (max 32 per stat) that does it: with the fewest points ("Minimum points") or using every
point for the best margins ("Perfect spread"). Everything runs in the browser; there is no server and no tracking.

- Four tools behind a home screen: **EV Builder** (the optimizer), **TeamBuilder** (team editor with partner suggestions, notes, saved versions, and the resistance finder), **The Calculator** (damage calculator modelled on Nerd of Now's NCP VGC Damage Calculator) and the **Battle Analyzer** (reads Showdown replays and sums up your games). The page always opens on the home screen, also from a share link.
- Ships as one HTML file, `dist/EVSmith.html` (about 890 KB), plus `sw.js`, `manifest.webmanifest` and `icons/` next to it
  for the installable/offline version (only used when served over http/https).
- Repository: `github.com/algos00/evsmith` (public, MIT). Live: https://algos00.github.io/evsmith/ (GitHub Pages).
- Unofficial fan project. Never imply affiliation with Nintendo, Game Freak, Creatures or The Pokémon Company. Sprites
  and artwork are **not** stored in the repo; the page loads them at runtime from the PokéAPI sprites repository. The one
  exception is the 3D hero model `src/hero/garchomp.glb` (CC BY 4.0, by Icefer547 on Sketchfab, textures reduced to 1024 px WebP):
  keep its credit in the footer (`template.html`) and in the README, and say so if the model changes.
- No runtime dependencies in the app. Node >= 20 is only needed to build and test. Test dependencies live in `tests/`
  (`@smogon/calc` pinned to 0.12.0). `tools/` has its own dependencies (`three`, `esbuild`) used only to
  bundle the 3D hero; the bundle `src/hero/hero.js` is committed, so building and CI never need them.

## Conventions

- Chat with the maintainer is in Italian. Code, comments, commit messages, issues and docs are in English. The only
  Italian in the repo is the interface translation (`src/i18n.it.js`).
- Commit subjects: short, imperative, no prefix (`Fix header pictures overlapping the text at 1000-1199px`,
  `Release 1.3.0`). History on `main` is linear; no branch policy has been set.
- Edit `src/`, never `dist/` (it is git-ignored and rebuilt).
- Do not hand-edit generated files: `src/data.js`, `src/stats/*.js`, `src/sprites.js`.
- For a non-trivial change, agree on the plan with the maintainer first (files touched, behaviour, alternatives).
- Report test results as they are: failures, skipped steps and things not run.

## Layout

| path | what it is |
|---|---|
| `build.js` | assembles `dist/`: replaces every `@@src/file@@` marker in `src/template.html` (`@@src/stats/*@@`: all the statistics files), fills `{{version}}`/`{{build}}`, computes the CSP |
| `src/template.html` | page structure and texts (including the built-in guide and disclaimer) |
| `src/style.css` | styles, mobile first, two columns from 1000 px |
| `src/engine.js` | damage engine (`ENG`) |
| `src/ui.js` | optimizer (`solve`, `sv`, `gp`, `ko`, ...), the EV Builder and shared interface |
| `src/kochance.js` | chance to knock out (`KO`, no DOM): rolls over several turns, hazards, berries, end-of-turn effects |
| `src/calcui.js` | Calculator interface (`CALCUI`). State key `evsmith.calc.v1`. The tools talk through `EVUI` (`ui.js`), `TEAMUI` (`teamui.js`) and `CALCUI` |
| `src/teamlogic.js` | TeamBuilder suggestions (`TEAM`, no DOM): sub-scores meta / type / roles and their weights; the resistance finder's ranking (`resist`) |
| `src/teamui.js` | TeamBuilder interface; it uses the helpers `ui.js` exports in `window.EVUI`. State key `evsmith.team.v1` |
| `src/teamhistory.js` | saved versions of a team and the differences between two (`TEAMLOG`, no DOM). Variants are ordinary entries of the saved teams that share `group`; they are appended, never inserted, so the indexes other tools hold do not move |
| `src/replay.js` | Battle Analyzer logic: reads a Showdown battle log (replay JSON, saved page or text), tallies games, picks observations (`REPLAY`, no DOM) |
| `src/analyzerui.js` | Battle Analyzer interface; games and notes are saved as `evsmith.games.v1` and are part of the backup. Games point to a team by its `id` |
| `src/finderui.js` | resistance finder interface (in TeamBuilder). State key `evsmith.finder.v1` |
| `src/regs.js` | the regulations (dates, Limitless format id, whether statistics are collected); used by the app and by `tools/update-stats.js` |
| `src/stats/<reg>.js` | usage counts of one regulation, online tournaments and Showdown ladder apart, **generated** by `tools/update-stats.js` |
| `src/stats.js` | chooses a regulation and a source and derives `TMETA`, `TDATA`, `META`, `TEAMDATA` from its counts (`STATS`, no DOM). The newest regulation is the default at every start |
| `src/statsui.js` | the selector at the top of the tools; calls `EVUI.onStats` after a change |
| `src/backup.js` | backup and restore of everything stored in the browser; each tool adds its part to `EVUI.backup` (`{id, get, clean, describe, set}`) |
| `src/i18n.it.js` | Italian texts, keyed by the English ones |
| `src/data.js` | Pokémon, moves, items, abilities for Champions, **generated** from Pokémon Showdown (the champions mod) by `tools/build-data.js`; ask the maintainer before regenerating |
| `src/sprites.js` | Pokémon name → PokéAPI sprite id, generated by `tools/build-sprites.js` |
| `src/shim.js` | `localStorage` fallback |
| `src/hero/` | the 3D hero: `hero.src.js` (source), `hero.js` (**generated** by `node tools/build-hero.js`: three.js + the source, minified, ~565 KB / 148 KB gzipped), `garchomp.glb` (486 KB). Copied to `dist/hero/` by `build.js` and to the Pages site by `release.yml` |
| `src/sw.js`, `src/manifest.webmanifest`, `src/icons/` | service worker (`{{version}}` is replaced at build time), manifest, icons (`tools/make-icons.js`) |
| `tests/` | regression tests (see below); nothing here ships |
| `tools/` | data refresh scripts, see `tools/README.md` |
| `.github/workflows/` | `test.yml`, `release.yml`, `update-meta.yml` |

### The optimizer (`solve` in `src/ui.js`)

Exhaustive and exact: every spread (each stat at most 32, total at most the limit) is ranked by a score compared lexicographically:

1. the ticked HP Optimizations in their list order (Recovery, Life Orb...), **in both modes and before any goal**: they are requirements, the spread is
   built around the HP stat they give (changed 2026-12-06 at the maintainer's request; before, they came after the goals);
2. for every goal in list order, 1 if met (the list order is the priority: it decides what is given up when not everything fits; a Survive goal joined
   to the one above moves with it);
3. *Perfect spread only*: the margins of all Survive / KO goals that are met, as one list sorted worst first (leximin: lift the weakest margin, then
   the next...; every goal weighs the same). Per goal: its chance in %, and its margin in whole % (Survive = HP left after the strongest rolls, rounded
   down; KO = weakest roll as % of the target's HP, rounded down, at most 100: more overkill is worth nothing). A goal that is not met counts 100 twice;
4. *Perfect spread only*: the stat the nature raises ends on a "bump" (its last point bought +2 stat) or at 0 points;
5. *Perfect spread only*: Max / Min HP (only a preference; in both modes `spendFree` also uses it for the leftover points);
6. fewer points.

Damage only depends on few stats, so the search is split into a defence block (HP, Def, SpD; also Atk when a Survive goal uses Foul Play, which is
then looped over) and an offence block (Atk, SpA, Spe). For every point cost the best score of each block is kept and all pairs of costs are merged.
This is exact because the blocks score different goals and leximin does not change when the same elements are added to both sides. A score is
`{f, g}`: `f` holds the coordinates that add up between blocks, `g` the sorted margin elements. The optimizer assumes the damage rolls do not depend on
the HP points (it asks the engine with 0 HP points; `tests/optimizer-bruteforce.js` checks this against full-spread engine calls). Points that improve
nothing go through `spendFree` (the "where should leftover points go" setting) in both modes. Margins are whole percent so that equal-looking spreads
tie. The HP conditions rank before the goals and the margins, and the margins are balanced instead of ranked, on purpose (decided with the maintainer on 2026-11-24
after the Mega Floette example: Recovery is worth more than 1-2% of damage, and a single Survive goal must not take every point).

Tournament-meta goals (`metaGoals`) are ordinary goals appended after the user's, flagged `meta`: Survive the most used attacks, Speed, and *KO the most
used Pokémon with the moves of the user's KO goals* (assumed bulk: 32 HP and 0/16/32 in the stat that is hit; damage to deal 33-100% of their HP, chance
at least 100/50/25%; no Helping Hand, no boost). The tournament data has no Stat Points, so the bulk is an assumption of the user's. The meta is capped at `META_MAX` (60) goals, most used Pokémon first, because every goal is one more item in the exhaustive search. Their extra points
are limited by the "how many extra points can the meta use" setting, counted from the "Minimum points" result of the user's own goals.

### Things that break quietly

- **The 3D hero** exists only over http/https (the loader in `template.html` adds `<html class="has-stage">`); from `file://`, without WebGL, on a lost context or if `hero/` fails to load, the class is removed and the old header (`.top`) shows. Both headers carry the same logo/h1/tagline, so edit both. After changing `hero.src.js` run `npm install --prefix tools && node tools/build-hero.js` and commit `hero.js`. Nothing tests the hero automatically (the e2e test for it was removed with the rest). It was checked by hand only in Chrome with software WebGL; not checked: offline (the service worker caches it only after a first view), real GPU, Safari and Firefox. If it fails to load, the header briefly shows the hero layout before falling back.

- **Content-Security-Policy.** `build.js` hashes every inline `<script>` and writes the CSP. `connect-src 'self' blob:`, `script-src` has `'self'` for the hero module, images only
  from `'self'`, `data:`, `blob:` and `raw.githubusercontent.com` (`blob:` is what the glTF loader needs for the model's WebP textures), fonts only from Google Fonts. A new external resource or network
  call needs a deliberate CSP change in `build.js`; always rebuild after touching a script.
- **Test loader markers.** `tests/lib/load.js` cuts the optimizer core out of `src/ui.js` between the text
  `var A=ENG;` and the comment `/* ---------- UI ---------- */`, and pulls `newField`, `flatField`, `oppCfg`, `newGoal` by
  name. Moving or renaming those breaks every test that loads the app. New functions the tests need go into the `SOLVE`
  export at the bottom of `load.js`.
- **Translations.** Keys of `I18N_IT` are the exact English strings used in `template.html` (`data-i18n`,
  `data-i18n-ph`, `data-i18n-title`) and in the scripts (`tr()`, `N_()`). Change an English text and its key must change too;
  `tests/i18n.js` reports missing and unused keys. Game names (Pokémon, moves, abilities, items, natures) stay in English.
- **Sections:** `<html data-view="home|ev|team|calc|analyzer">` (CSS shows the matching block); `setView` in `ui.js`. The address is not changed, the history entry holds the section.
- **Browser storage keys:** `evsmith.state.v1` (saved form), `evsmith.team.v1`, `evsmith.finder.v1`, `evsmith.calc.v1`, `evsmith.games.v1` (the Battle Analyzer's games and notes), `evsmith.lang` and `evsmith.stats.v1` (online tournaments or ladder; the old value `official` reads as online; the regulation is not stored on purpose). **Whatever is newly stored must also join the backup** (`EVUI.backup`), and its `clean` must accept old backups. Share links use `#s=`. Changing the state
  format must stay readable by old saved states and old links (`cleanState`, `decodeShare`).
- **Service worker cache** is named after the version (`evsmith-<version>-shell`); a release invalidates it by itself.
- **Usage globals change at run time.** `TDATA`, `META` and `TEAMDATA` are replaced when another regulation or source is chosen: read them when needed, or refresh your copy in an `EVUI.onStats` handler.
- **Usage data requests** wait 6.5 s between calls to Limitless (it allows about 50 in 5 minutes) and 2 s to Smogon. Do not lower it.

## Commands

```
npm ci --prefix tests     # test dependencies, once
npm run build             # writes dist/
npm test                  # build + quick checks (use while developing)
npm run test:full         # build + everything (before a release; CI runs this)
npm run update-stats      # refresh src/stats/ (network, up to an hour the first time; see tools/README.md)
npm run update-sprites    # refresh src/sprites.js (one request)
```

Single checks, from `tests/`: `node compare-smogon.js [seed] [cases]`, `node optimizer-bruteforce.js [seed] [scenarios]
[autoNatureScenarios] [k/n]`, `node situational.js`, `node features.js`, `node app-logic.js`, `node contrast.js`,
`node team.js`, `node teamhistory.js`, `node analyzer.js`, `node backup.js`, `node stats.js`, `node calculator.js`, `node i18n.js`. A failing check in `run-all.js` prints the exact command to reproduce it. `EVSMITH_HTML=path`
tests another build.

### What to run when

- Changed text, CSS or markup only: `npm test`, then look at the page yourself (there are no browser tests: layout, the header
  at 1000-1199 px, the Italian interface and the 3D hero are checked by hand).
- Changed `engine.js`, `ui.js` optimizer code or data: `npm run test:full`.
- Before tagging a release: `npm run test:full`, no exceptions (see Release).

## Tests and timings

What each check does is in `tests/README.md`. In short: the damage engine and the situational abilities are compared with
`@smogon/calc` on random cases; the optimizer is compared with an exhaustive search; `features`, `app-logic`, `contrast`,
`team`, `stats` (collection and tables of the usage data), `calculator` (knock out chance and the Calculator's engine options) and `i18n` cover the rest. There are **no browser (end-to-end) tests**: `tests/e2e.js` was removed on 2026-11-19 at the
maintainer's request (too slow for what it gave). It covered keyboard use, a full calculation, import, share link, layout at 10
widths, accessibility names, the Italian interface and offline mode; those are now checked by hand.

Timings on the maintainer's machine (12 logical cores, shared with other work, so they vary by 10-20%):

| date | change | quick | full |
|---|---|---|---|
| 2026-11-19 | before the speed-up | 4.7 s | 79.3 s (parallel part 56.5 s + e2e 22.7 s) |
| 2026-11-19 | after the speed-up | 3.4-3.9 s | 32-37 s (parallel part about 15.5 s + e2e 16-20 s) |
| 2026-11-19 | e2e removed | 3.4-3.9 s | about 15 s (parallel part only) |
| 2026-11-24 | exhaustive optimizer + new `weather.js` and `regression.js` | about 14 s | about 65 s |

The CPU time of the full run went from about 560 s to about 155 s. What changed:

- `optimizer-bruteforce.js` (that speed-up is history: the optimizer and its test were rewritten on 2026-11-24, see below).
- `run-all.js`: a work queue of processes (slowest checks first) instead of one fixed shard per process, with a number of
  optimizer parts tied to the core count (more only adds start-up time: each process loads the app).

Notes learned while doing it:

- The optimizer test now calls the engine on every full spread of small scenarios (no tables), so it is slower than before but does not
  share the solver's assumptions. A solve takes 0.1-2 s in the browser; the slow case is Auto nature with many tournament-meta goals (60, the cap `META_MAX`: about 7 s). Natures that affect the same stats the same way share one result per block.
- The tolerated numbers of unexplained engine differences (0.05% of cases) and the "expected Champions-data differences"
  are explained in `tests/README.md`; do not raise them to make a run pass.

## CI and repository settings

- `test.yml`: runs `npm run test:full` on every push to `main` and on pull requests (Node 22, `ubuntu-latest`).
- `release.yml`: runs on a pushed `v*` tag. Checks that the tag equals `package.json` version, runs `npm run test:full` again,
  builds, creates the GitHub Release with `EVSmith-vX.Y.Z.html` attached (if the release exists already, it only adds or
  replaces that file), and deploys GitHub Pages when the repository variable `PUBLISH_PAGES` is `true` (it is).
- `update-meta.yml` (*Update tournament statistics*): Mondays 05:17 UTC (and on demand) runs `tools/update-stats.js`. On `main` it opens a pull
  request if `src/stats/` changed; started on another branch it commits the files to that branch. The cache of team lists is kept between runs
  (GitHub Actions cache). The log lists the events left out or flagged. The
  PR is opened with the workflow token, so the *Test* workflow does **not** start by itself on it: run the checks (or push an
  empty commit) before merging. Needs *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*.
  Merging and releasing stay manual.
- The repository *About* description is empty; the README says where the live page is.

## Release (deploy)

A release is a version tag. Pushing the tag builds, tests, publishes the GitHub Release and updates the live page.

1. Make sure `main` has everything you want and the working tree is clean.
2. Run `npm run test:full` **locally** and see it pass. The quick set does not include the end-to-end checks; the first 1.3.0 run
   failed in CI on a layout check (a header overlap) that was then still in the e2e set; that set no longer exists, so look at the page.
3. Choose the version (semantic: fixes `X.Y.Z+1`, features `X.Y+1.0`). Set `version` in `package.json` and add a section to
   `CHANGELOG.md` (user-visible changes; the changelog does not list test or tooling work unless it matters to users).
4. Commit as `Release X.Y.Z` and push `main`. Wait for the *Test* workflow on that commit to be green
   (`gh run watch`, or `gh run list -L3`).
5. Tag that same commit and push the tag: `git tag vX.Y.Z && git push origin vX.Y.Z`. Where tags cannot be pushed, the
   maintainer creates the release on the GitHub website with the new tag `vX.Y.Z` on that commit; the file is added by the
   workflow.
6. Watch the *Release* workflow (`gh run watch`). Then check `gh release view vX.Y.Z` (the HTML file is attached) and that
   https://algos00.github.io/evsmith/ shows the new version in the footer.

### Never move a published tag: ship a patch version instead

If anything is wrong after a tag was pushed (the *Release* workflow failed, a bug was found, a file is missing), **do not delete,
re-create or force-push the tag**, even when the Release workflow failed before publishing anything. Fix the problem on `main`
and release the next patch number (for example `v1.3.1` after a problem with `v1.3.0`): bump `package.json`, add the
changelog entry, run `npm run test:full`, commit `Release 1.3.1`, tag `v1.3.1`.

Why: people may already have downloaded `EVSmith-v1.3.0.html`, and the service worker, Pages and the Release page all
identify a build by its version; two different builds with the same number cannot be told apart. History: `v1.3.0` was moved
once (the first *Release* run failed on the header-overlap check, the fix was committed and the tag re-pointed at the fix). It is
the only move visible in the Actions history, and it is the reason for this rule. A failed tag is cheap: leave it (and its failed run) alone and publish the
next patch.

A release that has already been published and turns out bad can be marked as pre-release or edited in the GitHub UI, but the
fix is always a new version.

## Data and licenses

- Code: MIT (`LICENSE`). Game data: generated from Pokémon Showdown (MIT; its notice is included in the built page).
- Usage data: counts from Limitless TCG (public API; its terms say nothing about redistributing counts) and from the Pokémon
  Showdown statistics Smogon publishes (no license file comes with them; pkmn/smogon describes the aggregated statistics as public domain).
- Before adding a source, check where its data comes from and what its terms allow, and tell the maintainer first. Pokedata (official
  events) was removed in 1.8.1: it appears to be derived from RK9.gg, whose terms forbid automated extraction.
- Pokémon names and pictures belong to their owners and are not covered by the MIT license.

## Ideas not done yet

- Speed up the optimizer's own solver (see the profile note above).
- Fill in the repository description on GitHub.
