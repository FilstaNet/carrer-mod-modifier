# Modifier v0.12.0 - 64-club regions and a deeper Player Career

Made for game beta.35 (older game versions were not tested with this release). Builds on v0.11.6.

**The new league system is for new careers. Careers saved with an earlier version keep their league system; the Player Career features and the new screens also work in older saves.** Keep a copy of a save you care about.

## New: 64 clubs per region (new Manager careers, and "Extended" Player Careers)
- One pool of 64 clubs in every region, with logos and tags. No promotion or relegation.
- Before each Open: a **Play-In** (64 clubs, double elimination, 32 go through), then the Swiss, then the Open.
- A week after each Open: the **Challenger Cup** for the 32 clubs knocked out in the Play-In. Prize money, followers and morale, no points. It shows only once you are in it.
- **Winter Cup** (5-7 December): the top 32 clubs, prize money only.
- Clubs ranked 41-64 start **Orgless**: no staff or facilities, a small budget, and sponsor offers at a new season for good Open finishes.
- Board targets follow your club's rank and are judged on each split.

## New: Player Career
- Choose **Normal** (the game's 16 clubs and events) or **Extended** (the 64 clubs above) on the new-career screen.
- **Chats** in the game's own Chat window: your coach, agent, teammates and other players, next to the manager and agent.
  - Conversations with friendly, neutral and cold answers that continue.
  - Relationship bars, **friend** and **rival** labels, and personalities for the best players.
  - Players write to you first: news, ranked invites, advice, trash talk, concern when things go badly. New messages show on Home and while simulating from the calendar.
- **What relationships are worth:** coach development, agent pay and tips, teammate support, followers, recommendations to other clubs.
- **Ranked duos** build synergy that helps both players in simulated matches.
- **On Y:** friends follow you, answer your posts and mention you. Someone you fell out with may take a swipe.
- **Move region:** ask your agent; clubs abroad can bid in the off-season.
- **Betting** with your own money (a tile on Home), **content creators** paid from your wage.
- **Career story** tab: season by season, clubs, records, trophies and a Hall of Fame score.
- Ready-made lines in the Y post box.

## Changed: tournaments and screens
- Groups of eight (Opens, Majors, LCQ, Worlds) are drawn as upper and lower brackets.
- The **Esports World Cup** is played like an RLCS Open: two double-elimination groups of eight and a double-elimination playoff. One already drawn in a save keeps its old format.
- New **champion pictures** for the Kick-Off Weekend, Challenger Cups, Winter Cup, Esports World Cup, Last Chance Qualifier and the 1v1 / 2v2 events. Home also shows the 1v1 / 2v2 winners.

## Fixed
- The launcher exits when the game is closed early (the "already running" message), and a successful start is no longer reported as failed.
- Without a game path the launcher looks for the installed game.
- The Open bracket no longer shows twice on the event page.

## Good to know
- **All messages and social posts are invented for the game.** Players named in them never said or wrote any of it.
- This is an unofficial fan mod, not connected to or endorsed by the makers of the game, Psyonix or the RLCS.
- Many newly added clubs and players have placeholder ratings, and some nations and birth dates are generated.
- The new Player Career balance (gains, chances, offers) is a first pass.
- The new Player Career text is in English only.
- Matches you play yourself in Rocket League get no synergy or relationship boost; simulated matches do.
- Windows may warn about the file because it is not code-signed.

## Notes for testers
All automated tests pass. Many screens were checked in tests and in a browser preview, not by eye in the real game: please report anything that looks or behaves wrong, with %TEMP%\btier-injector.log.
