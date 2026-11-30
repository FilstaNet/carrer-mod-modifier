# Changelog

## v0.13.0 (since v0.12.1)

Requires game beta.36.

### New
- Custom tournaments: a Tournaments tab in the World editor (form or Step by Step) to make your own events: stages, dates, who plays, prizes, bonuses and awards. They travel with the world file and run next to the official season, with their own calendar entries, brackets, tables and match names.
- Awards Night: a gala ten days after the World Championship with nine awards, a red carpet, your speech, and followers, morale and money for the winners.
- Season recap: animated slides about your season in 12 looks (a different one each season), from the "Season complete" card and from Season history.
- Live standings: after an event or a Swiss round, a Home card plays the table update; Standings rows slide when the order changes.
- Bracket path: when your run in an event ends, your route is drawn on the real bracket.
- Trophy cabinet: a trophy for every event you win, on shelves that fill over the seasons, plus your Awards Night awards. In the Trophy room and from the Club screen.
- The ceremonies also run in Normal Player Careers and follow you when you change clubs.
- "Animations" switch in the career menu turns every Modifier animation off.

### Faster and smaller
- Days simulate about 2-3 times faster in a new 64-club career, less in older two-tier ones. Results are unchanged: the same seed gives the same save.
- Long careers need about a third less time per day (retired players are kept behind the active ones), also without changing results.
- Smaller saves: seasons older than the last two keep every result and game score but drop the per-player lines of other clubs' games (your own matches stay complete), and the Y archive keeps the newest 3,000 posts plus your own and the ones you liked. A 4-season career: 9.9 MB instead of 15.1 MB. Older saves shrink on the first day you play them.

### Easier and safer
- The Modifier finds the installed game, so it no longer has to sit in the game folder.
- Starting it while the game is already running says so at once.
- A downloaded update must match the checksum GitHub lists for the release file.
- A message tells you when your game version differs from the one the Modifier was made for.

### Fixed
- Updated for game beta.36.
- A post about a new signing names the old club instead of showing "[fromTeam]".
- Old social posts are trimmed oldest first. Before, newer history could disappear while the very first posts stayed.
- If one part of the Modifier fails to load (for example after a game update), the rest still loads. The version label says so and the log names the part.
- The launcher removes the folders earlier versions unpacked (about 90 MB each).

## v0.12.1 (since v0.12.0)

### Fixed
- Scrims, showmatches and showdowns: "Sim game" plays one game per click instead of the whole series.

## v0.12.0 (since v0.11.6)

Requires game beta.35 (older game versions were not tested).

### Added
- 64 clubs per region for new Manager Careers and Extended Player Careers, with logos and tags.
- Play-In before each Open, Challenger Cup a week after it, and the December Winter Cup.
- Orgless clubs (ranked 41-64) with sponsor offers, and board targets that follow your rank.
- Player Career: choose Normal (16 clubs) or Extended (64 clubs).
- Player Career: coach, agent, teammates and other players in the game's Chat, with continuing conversations.
- Player Career: relationships with friend and rival labels, personalities, and perks from good relationships.
- Player Career: players message you first, including ranked invites, trash talk, worried messages and offers to mention you to their club.
- Player Career: ranked duo sessions that build synergy.
- Player Career: friends follow you, reply to your posts and mention you on Y.
- Player Career: moving to another region through off-season offers.
- Player Career: betting with your own money, content creators, Career story tab and ready-made Y posts.
- Champion pictures for the Kick-Off Weekend, Challenger Cups, Winter Cup, Esports World Cup, Last Chance Qualifier and the 1v1 / 2v2 events.

### Changed
- Groups of eight are drawn as upper and lower brackets.
- The Esports World Cup uses the RLCS Open format: two double-elimination groups of eight and a double-elimination playoff.
- Home shows the champion card for 1v1 and 2v2 winners.
- Player Career Home has a Betting tile under Notifications, and new messages switch it to Chats.
- Challenger Cups appear only once you are in one.

### Fixed
- The launcher exits when the game is closed early, so it no longer reports that it is already running.
- A successful start is no longer reported as failed.
- The launcher finds the installed game without a path.
- The Open bracket no longer shows twice on the event page.
