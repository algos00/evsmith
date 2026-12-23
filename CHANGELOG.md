# Changelog

All notable changes to EVSmith. Versions follow the Git tags (`vX.Y.Z`).

## 1.14.1

- Usage data for **Reg M-D** (online tournaments): it is now the default regulation. Tournaments that Limitless still labels M-C are counted for M-D.
- Backup: the Battle Analyzer games are listed after the teams, and restoring two teams with the same id no longer mixes them up.
- TeamBuilder: **Undo** after a copy or move is withdrawn once one of the two teams is edited, and switching team cancels a move in progress. A name read from a pasted team applies to all its variants.
- Battle Analyzer: the notes follow the team filter, a newly saved version becomes the selected one, and two teams with the same name are counted apart.

## 1.14.0

- TeamBuilder: a **Notes** tab with a notepad for each team and each variant, kept apart from the versions and included in the backup. A dot on the tab shows when there are notes.

## 1.13.1

- The four sections are now called **EV Builder**, **TeamBuilder**, **The Calculator** and **Battle Analyzer**, in the menu, on the home screen and in the texts.

## 1.13.0

- Teambuilding: press and hold a Pokémon in the six places and drag it onto another team (or a new one), then choose **Copy** or **Move**. A full team asks which Pokémon to replace, and **Undo** appears for a few seconds. The button “⇄ Move to another team…” on the set does the same with a tap.

## 1.12.2

- EV Builder: the ticked **HP Optimizations** (Recovery, Life Orb, Sitrus Berry…) now come first, in both Minimum points and Perfect spread. The HP stat is set to fit them and the goals are solved with the points that remain, so a goal can no longer override them. If a goal cannot be met any more because of that, the result says so.
- EV Builder: in “Get a KO”, the damage to deal (for example 75% of their HP, without a KO) sits next to the chance, is called “Damage to deal (% of their HP)” and shows in the results.

## 1.12.1

- Calculator: “Load a set” lists only the saved sets of the Pokémon chosen, under the team they are in. With no Pokémon chosen it still lists them all.

## 1.12.0

- New section **Analyzer** (first version): add Showdown replays (saved files or the battle log), see results by team and team version, lead, Pokémon brought and opposing Pokémon, read what stands out and keep notes. Replays are read on the device. The games of a best-of-3 are grouped as a set with its score. The notes card shows an automatic turn-by-turn account of each game, kept apart from your own notes. Write your Showdown name once and your side is recognised in every replay.

## 1.11.0

- Teambuilding: **team history**. Save versions of a team (with an optional note), compare any two to see what changed, and restore an old one: it is added after the others, so nothing is overwritten. Up to 30 versions per team, included in the backup.
- Teambuilding: **variants**. Keep several versions of the same team side by side, each with its own history, and compare them.
- The notes at the bottom of the page are folded: the “Unofficial fan project” paragraph stays visible and opens the rest.
- Teambuilding has a new layout: the whole team as six buttons with one Pokémon edited at a time, team actions in a menu, a single “Send to” button, and weaknesses and suggested partners in a side panel you can close (a tab at the bottom on phones).

## 1.10.1

- Regulation M-C statistics updated: online tournaments up to December 2 (184 events, 15735 teams) and the Showdown ladder with November added.
- Regulation M-D: statistics are now collected for it. None are available yet.

## 1.10.0

- **Regulation M-D.** Added the 24 new Pokémon (Dondozo, Tatsugiri and its forms, Heatran, Regigigas, Kecleon, Flamigo, Porygon-Z, Regidrago, Zangoose, Regieleki, Greninja-Bond and others), the 6 new Mega Evolutions, the 8 new items (Choice Band, Choice Specs, Assault Vest, Weakness Policy, Toxic Orb, Flame Orb, Adrenaline Orb, Mirror Herb), their moves and sprites. Data comes from Pokémon Showdown, which has enabled M-D.
- Damage engine: Choice Band, Choice Specs, Assault Vest, Toxic Orb and Flame Orb (counted as the holder’s status for Guts and Toxic Boost, and for Facade with them), Toxic Boost, Transistor, Dragon's Maw, and the Water immunity of Storm Drain.
- **Commander.** When Dondozo is the target, a checkbox says that Tatsugiri is in its mouth: Dondozo gets +2 in every stat and spread moves hit it as a single target (no ×0.75). Available in the Calculator and in the EV Builder (your Pokémon and the goals); saved, shared in links and included in the backup.

## 1.9.0

- Teambuilding: new **resistance finder**. Enter Pokémon and their moves, or copy your team, and get the Pokémon ranked by immunities, immunities to STAB moves, resistances and resistances to STAB moves. Compare the most used Pokémon, every one in the usage data or every one in the game. What you enter is saved in the browser and included in the backup.
- Fix: partner suggestions and weaknesses now count the Ground immunity of the Eelevate ability.
- Fix: partner suggestions and weaknesses now count that Dry Skin and Fluffy make a Pokémon weak to Fire, as the resistance finder does.
- Fix: the resistance finder now counts that Punk Rock halves sound moves.
- Fix: the moves of a Pokémon with Long Reach no longer count as contact moves.
- Fix: importing the word “constructor” as a Pokémon or move, or opening an altered link or backup with it, no longer causes an error.

## 1.8.1

- **New data sources.** The app now offers **online tournaments** (Limitless TCG, the default) and the **Showdown ladder** (monthly statistics published by Smogon, weighted towards stronger players, rating cutoff 1630). The official event data from Pokedata was removed.
- Online tournaments now count from 50 players (it was 25).
- Mega Pokémon are shown with their own ability in the tournament data (it was the one they have before Mega Evolution).
- Reg M-C: added the tournaments of its first two weeks that Limitless TCG marks as custom, and left out tournaments played with rules of their own (off meta, one type, themed cups).
- Texts no longer call everything "tournament" data, since the ladder is not a tournament.
- For maintainers: `tools/build-data.js` rebuilds the game data from Pokémon Showdown, ready for the Pokémon of Reg M-D.

## 1.8.0

- Tournament data is now kept **per regulation**, with **online events** (Limitless TCG) and **official events** (Pokedata) counted separately. Choose them at the top of the page; the newest regulation is the default every time the app opens.
- The data is read directly from Limitless TCG and Pokedata (it came from MunchStats before) and covers the whole regulation instead of the last 30 days. Teammate counts for the Teambuilding suggestions are included.
- New **backup**: save your teams, EV Builder setup, Calculator and preferences to a file (or copy them as text) and restore them, for example after the browser data was cleared.

## 1.7.0

- New third tool, **Calculator**: a damage calculator on its own screen, in the style of Nerd of Now's: two Pokémon with four moves each, Stat Points, natures, boosts, status, current HP, field options, damage rolls and the chance to knock out (with hazards, healing berries and end-of-turn effects).
- The three tools send sets to each other: from a team to the Calculator or the EV Builder, from a Calculator matchup to an EV Builder goal ("survive this move" / "get this KO"), from the EV Builder's goals and result to the Calculator, and from the Calculator or the EV Builder into a saved team.
- Fix: for Body Press, the EV Builder's Survive goals now use the opponent's Defense points and boost (it uses Defense, not Attack, to deal damage).

## 1.6.0

- The page now opens on a home screen with two tools, also from a share link: **EV Builder** (the optimizer, as before) and the new **Teambuilding**.
- Teambuilding: build a team as in Pokémon Showdown (item, ability, nature, moves, Stat Points), import and export it as Showdown text, and keep several teams, each shown with its name and small pictures of its Pokémon.
- Suggested partners, each with a short reason, once the team has a Pokémon: usage, shared weaknesses, own-type coverage and missing moves. Teammate counts from tournament team lists are not collected yet, so overall usage is used for now.
- The interface starts in English; Italian is chosen with the 🌐 button and remembered.

## 1.5.0

- New optimizer: an exhaustive search over every spread (max 32 per stat, 66 points) with a proven result, replacing the old greedy one.
- Two modes: **Minimum points** (as before) and **Perfect spread** (uses the points for the best margins: Recovery and other HP Optimizations first, then every calculation balanced so the weakest margin is lifted first, then the stat your nature raises lands on a bump).
- Your goals are now a priority list: drag the handle or use the ↑ ↓ buttons. The first goal counts most; if not everything fits, the ones lower in the list are given up first and the result shows which are met. Old saves and links keep working (their Required / Important / Nice to have order is converted).
- Survive goals have a “Your Def boost” and “Your SpD boost”.
- Helping Hand is only counted when ticked in the goal's “Field, Weather & Multiplicator” box (the box on KO goals is gone); otherwise you only get the hint that it would give the KO.
- Tournament meta: a new option to knock out (or deal a share of the HP of) the most used Pokémon with the moves of your KO goals, with an assumed bulk; the meta is capped at 60 goals.
- “HP Optimizations” (renamed, ordered by importance).
- Fix: Parental Bond's second hit is now 25% of the base damage before the damage rolls, as in the game (it was off by a point in many cases).

## 1.4.1

- 3D hero: the model is smaller so it no longer overflows, and the hero uses `dvh` so it fits Safari's moving toolbar.

## 1.4.0

- 3D hero: a full-screen, draggable (mouse, touch, arrow keys) Garchomp model at the top of the page when it is served from GitHub Pages and WebGL works; otherwise the normal header stays.

## 1.3.0

- Italian interface (🌐 button), chosen automatically from the browser language the first time and remembered.
- Import a Pokémon Showdown set, and “Check my spread” to test the points you already have without optimizing.
- Keyboard use and screen readers: the Pokémon/move suggestions work with arrows, Enter and Esc; every field has a name; type-coloured buttons keep readable contrast.
- Installable app with offline cache when served from GitHub Pages; header pictures load after the page.
- Development: quick tests in about 5 s, full tests with end-to-end checks in Chrome for CI and releases; weekly workflow that proposes tournament data updates as a pull request.

## 1.2.0

- Pokémon pictures from PokéAPI, hexagon chart of the spread, new type-coloured look.

## 1.1.0

- Extra HP optimizations (Leftovers, Sitrus Berry, Life Orb, Substitute, poison and more).

## 1.0.0

- First public release.
