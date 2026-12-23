# EVSmith

Tell EVSmith what your Pokémon must **survive**, **KO** and **outspeed**, and it builds the 66-point Stat Point spread that does it, either with the fewest points ("Minimum points") or using all of them for the best margins ("Perfect spread"). Goals are ranked by their order in the list, which you can change by dragging or with the arrow buttons. For Pokémon Champions (level 50, doubles, VGC).

It is a single HTML file with no server and no tracking.

> **Unofficial fan project.** Not affiliated with, sponsored by or endorsed by Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and all related names are trademarks of their respective owners.

## Use it

- **Online:** https://algos00.github.io/evsmith/ (installable, and usable offline after the first visit).
- **Offline file:** download `EVSmith-vX.Y.Z.html` from the [latest release](../../releases/latest) and open it in a browser.

A usage guide is built into the page ("How to use EVSmith").

## What it does

- Survive, KO and Speed goals with priorities; weather, terrain, screens, Tailwind, Helping Hand and more per goal.
- Tries every nature, or the one you choose; keeps the points you want fixed.
- For KO goals, shows the minimum points **with and without Helping Hand**.
- Optional meta goals: survive the most used attacks, outspeed the most used Pokémon, and knock out (or take a share of the HP of) the most used Pokémon with your own KO moves.
- Explains which goal needs each point, and can spend leftover points for the best resistance or to tune the HP stat (Leftovers, Sitrus Berry, Life Orb, Substitute, poison…).
- Usage data per regulation, from online tournaments or the Showdown ladder (see below).
- Pokémon pictures, a hexagon chart of the spread, and a type-coloured theme for light and dark mode.
- Share a setup as a link; import a Showdown set and check it ("Check my spread"), or export the result to Showdown.
- English and Italian interface (🌐 button; English by default). Game names stay in English, as in Showdown.
- Works with keyboard and screen readers.

## TeamBuilder

The home screen leads to four tools: **EV Builder** (everything above), **TeamBuilder**, **The Calculator** and the **Battle Analyzer**.

- Build a team of up to six sets, as in Pokémon Showdown (item, ability, nature, moves, Stat Points); import and export it as Showdown text. Keep several teams, each with its own name and small pictures of its Pokémon; they are saved in your browser.
- One Pokémon is edited at a time, picked from the six places of the team. Weaknesses and suggestions are in an Analysis panel that can be closed (wide screens) or in a tab at the bottom (phones).
- **History:** save versions of a team, compare two of them (Pokémon added and removed, item, ability, nature, moves, Stat Points) and restore an old one. **Variants** of a team are kept side by side, each with its own history. Both are saved in your browser and in the backup.
- Once the team has a Pokémon, get suggested partners, each with a short reason.
- The score combines teammates and usage (about 44%), shared weaknesses and coverage (37%) and missing moves (19%). For coverage, a partner only counts its attacks of its own types. The score measures fit, not the chance to win.
- Teammate data comes from the usage data chosen at the top of the page. Where there is none, suggestions use overall usage, types and moves.
- **Resistance finder:** enter up to six Pokémon with their moves (or copy your team) and get the Pokémon ranked by how many of those moves they are immune to or resist: immunities, immunities to STAB moves, resistances, resistances to STAB moves, then fewer weaknesses; any of them can be put first. It compares the most used Pokémon of the chosen data, every Pokémon that data counts at least once, or every Pokémon of the game, each with its usage and with whichever of its abilities does best (named when it matters). Only damaging moves count; types and abilities count, items, weather and terrain do not change the result (except the type of Weather Ball and Terrain Pulse).

## Calculator

- A damage calculator on its own screen, modelled on [Nerd of Now's NCP VGC Damage Calculator](https://github.com/nerd-of-now/NCP-VGC-Damage-Calculator): two Pokémon with four moves each, the damage of every move in both directions, the damage rolls and the chance to knock out, with field options for doubles and singles.
- Start from a blank set, the most used set, a saved team member or a Showdown set.
- Known limits: abilities that change between the hits of one move (Stamina, Weak Armor), Klutz, Plus / Minus and terrain seeds are not applied, and Psychic Terrain does not stop priority moves. Protect blocks a move unless something gets through it.

## Battle Analyzer

- Add [Pokémon Showdown](https://pokemonshowdown.com) replays as saved files (HTML or JSON) or by pasting the battle log. They are read on your device: nothing is sent anywhere, and a replay link alone cannot be opened.
- Write your Showdown name once and your side is recognised. Each game can be linked to a team and to a saved version of it.
- Figures by team, version, lead, Pokémon brought, Mega Evolution and opposing Pokémon; best-of-3 games grouped as a set. "Brought" counts only the Pokémon that entered battle.
- An automatic turn-by-turn account of each game (knock outs, Mega Evolution, Tailwind, Trick Room and a few more events), kept apart from your own notes. It reports what happened, not why.

## Moving between the tools

The tools send sets to each other with buttons; nothing is synchronized behind your back.

- **TeamBuilder → The Calculator or EV Builder:** every set in a team has "Send to" buttons.
- **Between teams:** press and hold a Pokémon in the six places, drag it onto another team and choose Copy or Move (or use "Move to another team…" on the set). Undo is offered for a few seconds.
- **The Calculator → EV Builder:** "Use in EV Builder", or turn the current matchup into a goal ("survive this move", "get this KO"). Options the optimizer does not use are listed after the transfer.
- **EV Builder → Calculator:** open any goal, or the finished spread, in the Calculator.
- **The Calculator or EV Builder → TeamBuilder:** save the set into a team.

## Usage data

EV Builder, TeamBuilder and The Calculator show the same usage data, chosen at the top of the page:

- **Regulation:** the newest one with data is selected every time you open the app; earlier regulations stay available once there is more than one. A regulation is updated while it is played and then kept as it ended.
- **Online tournaments** (the default): the team lists of tournaments with 50 or more players on [Limitless TCG](https://play.limitlesstcg.com). Events with banned Pokémon or items, special rules, an unrecognised regulation or more than 5% of unknown Pokémon or items are left out.
- **Showdown ladder:** the monthly statistics [Smogon](https://www.smogon.com/stats/) publishes for the ladder of [Pokémon Showdown](https://pokemonshowdown.com), weighted towards stronger players (Smogon's 1630 rating cutoff). They cover many more battles, appear after a month ends, and are not tournament results.
- The two are counted separately. Only counts are stored: no player names.
- Collection starts with Regulation M-C. A new regulation needs the app's game data to be updated first; until then the app keeps showing the previous one and says so.

## Back up your data

Teams, the EV Builder setup, the Calculator, the resistance finder, the Analyzer's games and notes and your preferences are stored only in your browser. "Back up or restore your data" at the bottom of every page saves them all to a file (or as text to copy) and restores them from it; a restore replaces what is there, after asking, and can be undone until you leave the page.

## How it is checked

The damage engine is compared with [`@smogon/calc`](https://github.com/smogon/damage-calc) on random cases, and the optimizer with an exhaustive search; the page itself is not covered by automatic browser tests. See [`tests/README.md`](tests/README.md). Results are still estimates for planning: always test a spread in battle.

## Develop

Requires Node.js 20 or newer.

```
npm ci --prefix tests     # test dependencies (once)
npm run build             # writes dist/EVSmith.html
npm test                  # build + quick checks (a few seconds): use it while developing
npm run test:full         # build + every check (about 15 s on 12 cores)
```

Edit the files in `src/`, never `dist/`. How the code is organized, how to refresh the data, the test details and the release procedure are in [`AGENTS.md`](AGENTS.md). Changes are listed in [`CHANGELOG.md`](CHANGELOG.md).

## Data and licenses

- **Pictures:** Pokémon sprites and artwork are **not** stored in this repository. The page loads them at runtime from the [PokéAPI sprites](https://github.com/PokeAPI/sprites) repository (hosted by GitHub). They belong to Nintendo, Game Freak and The Pokémon Company and are not covered by the MIT license.
- **3D model** (header, only when the page is served online): “Garchomp” by [Icefer547](https://sketchfab.com/Icefer547) on [Sketchfab](https://sketchfab.com/3d-models/garchomp-dcb3101f15bb409d88c154e33dbcb118), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); textures reduced to 1024 px and converted to WebP. It *is* stored in this repository (`src/hero/garchomp.glb`). The character is © Nintendo, Game Freak and The Pokémon Company and is not covered by that license or by the MIT license. Shown with [three.js](https://threejs.org) (MIT).
- **Code:** MIT, see [`LICENSE`](LICENSE).
- **Game data:** generated from the public data of [Pokémon Showdown](https://github.com/smogon/pokemon-showdown) (MIT; notice included in the built page).
- **Usage data:** counts made from the team lists of [Limitless TCG](https://docs.limitlesstcg.com/developer) tournaments, read with its public API (its terms say nothing about redistributing counts), and from the [Pokémon Showdown usage statistics published by Smogon](https://www.smogon.com/stats/) (the [pkmn](https://github.com/pkmn/smogon) project describes the aggregated statistics as public domain).
