# Modifier v0.13.0 - custom tournaments, ceremonies and smaller saves

Made for game **beta.36** (older game versions were not tested with this release). Builds on v0.12.1. Existing careers keep working; keep a copy of a save you care about.

## New: your own tournaments
- A **Tournaments** tab in the World editor. Make an event with a form or **Step by Step**: stages (single or double elimination, round-robin groups, GSL groups, Swiss), dates from a calendar with clash warnings, who plays (your club, champions, qualifiers, circuits, regions, wildcards), prizes, followers, morale, points and rating bonuses, and awards (MVP, Finals MVP, top scorer and more).
- Tournaments travel with the world file (export / import) and start in new careers made with that world. They run next to the official season: calendar entries, brackets and tables in Season → Events, your matches named after the event.

## New: ceremonies
- **Awards Night**: ten days after Worlds, a gala with nine awards. Choose how you arrive and what you say; winners get money, followers and morale.
- **Season recap**: story slides about your season, a different look each season (12 looks).
- **Live standings**: the table update plays out after events and Swiss rounds.
- **Bracket path**: your route through an event, drawn on the real bracket.
- **Trophy cabinet**: every trophy you win on shelves that fill up over the years.
- All of them also work in Normal Player Careers. The **Animations** switch in the career menu turns them off.

## Faster and smaller
- Days simulate about 2-3 times faster in new 64-club careers; long careers about a third faster again. Results are the same as before.
- **Smaller saves.** Seasons older than the last two keep every result and game score, but no longer each player's line for other clubs' games (your own matches stay complete). The Y archive keeps the newest 3,000 posts, plus your own and the ones you liked. Measured: a 4-season career is 9.9 MB instead of 15.1 MB, and grows about half as fast. Older saves shrink the first time you play a day in them.

## Easier and safer
- The Modifier finds the installed game, so it no longer has to sit in the game folder.
- Starting it while the game is already running says so at once.
- A downloaded update must match the checksum GitHub lists for the release file.
- A message tells you when your game version differs from the one the Modifier was made for.
- If one part of the Modifier fails to load, the rest still works; the version label says "(part of it did not load)" and the log names the part.
- The launcher removes the folders earlier versions unpacked (about 90 MB each).

## Fixed
- A post about a new signing names the old club instead of showing "[fromTeam]".
- Old Y posts are trimmed oldest first.

## Good to know
- Season history of older seasons shows series and game scores, but player stats per game only for your own matches.
- This is an unofficial fan mod, not connected to or endorsed by the makers of the game, Psyonix or the RLCS. All messages and posts are invented for the game.
- Windows may warn about the file because it is not code-signed.

## Notes for testers
All automated tests pass. Screens were checked in tests and in a browser preview; please report anything that looks or behaves wrong in the game, with `%TEMP%\btier-injector.log`.
