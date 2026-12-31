# LanLoft

LanLoft is a companion web app for running LAN parties: it catalogs games and server status, schedules the event, shows attendees who's playing what, runs polls, tournaments and seating, and manages concessions orders, all gated behind a permission-group access model.

## Language

### Playing / ETI Tracker

**ETI**:
The external LAN-party client application installed on attendees' machines that periodically reports a hardware fingerprint to the backend so it can be matched to whatever game is running.
_Avoid_: Client, agent

**Playing record**:
A record stating that a specific machine is currently playing a specific game, upserted each time its ETI client checks in.
_Avoid_: Session, activity

**Hash**:
The anonymous, stable identifier for a machine, derived from a fixed set of its hardware fields; it doubles as the Playing record's key.
_Avoid_: Machine ID, fingerprint

### Game Catalog

**Game**:
The canonical catalog entry for a known game — its display name plus the identifiers used to look up its live server status and match ETI playing reports.

**Game information**:
A per-language descriptive content page about a Game, distinct from its catalog entry.
_Avoid_: Game description, game details

**Game server**:
A configured, addressable server instance for a Game, marked as either official/curated or community-run.
_Avoid_: Server

**Game server info**:
The live, polled status snapshot of a Game server — current map, connected players and bots, capacity.
_Avoid_: Server status

**Game search**:
An open "looking for group" request for a Game that other attendees can join, tracked through a status of open, running, or done.
_Avoid_: LFG, matchmaking

### Scheduling & Content

**Timetable**:
An entry in the LAN party's schedule: a titled activity with a start and end time.
_Avoid_: Schedule, agenda, event

**Seating**:
A single seat in the venue's seating chart, positioned on a grid and optionally claimed by a User.
_Avoid_: Seat plan

**List**:
A typed, language-tagged collection of text entries; currently powers the public rules page.
_Avoid_: Rule item

**Markup content**:
A named, language-tagged block of rich-text content used to render a static page.
_Avoid_: Page content, CMS content

**Menu**:
The set of navigation entries controlling which sections are shown to visitors.

**Download**:
A named, public download entry pointing to a stored file and an optional thumbnail image.

**Feedback**:
A free-text message submitted by an attendee, tied to the IP and username they submitted it under.

### Poll

**Poll**:
A question posed to attendees with an expiry and a flag for whether more than one option may be selected.

**Poll item**:
One selectable option belonging to a Poll.
_Avoid_: Poll option, answer

**Poll vote**:
A vote for a Poll item, cast by a logged in User. A User votes once per Poll (on several items at once if it allows more than one), the vote is final.

### Tournaments

**Tournament**:
A competition run in one of seven modes (single elimination, elimination with placements, double elimination, groups + playoffs, round robin, free for all by rank points or by in-game score), going from draft through registration and an optional check-in to running and done.
_Avoid_: Bracket (only the elimination Matches of a Tournament, which may have several), cup, league

**Tournament team**:
Who plays in a Tournament: one or more members, signed up for that Tournament only, since there are no permanent teams. A single player signs up as a team of one.
_Avoid_: Clan, squad, participant

**Captain**:
The member of a Tournament team who may rename it and remove members until the start: its creator, or, once they leave, the member who joined next. In a Tournament of single players the team bears the player's name, which its Captain can't change.
_Avoid_: Team leader, owner

**Guest**:
A member of a Tournament team without an account, added by name by an admin; a Guest can't log in.
_Avoid_: Anonymous player, placeholder

**Seed**:
A Tournament team's position in the draw, 1 the best; it decides who meets whom and who gets the Byes.
_Avoid_: Rank (a position within one Match), rating, and the database seed (`db:seed`, `seedExampleData.ts`)

**Bye**:
A Match that finishes on its own instead of being played: once the Matches feeding it are done, it holds no more teams than move on, so they all move on at once. A team that drops out does not make a Bye: an admin enters a result in which it loses.
_Avoid_: Free win, walkover

**Match**:
One encounter of two or more Tournament teams in a stage of a Tournament, such as the bracket, the losers bracket, a group, a round or a Placement bracket. The Matches of one round of a free for all are its heats.
_Avoid_: Game (a catalog entry), pairing, fixture

**Rank**:
A team's position within one Match, 1 the best: entered in N-way elimination and rank points Matches, following from the scores in the others.
_Avoid_: Place (a position in the Standings)

**Placement bracket**:
In elimination with placements, a bracket of its own in which the teams that lost in one round play for that round's places, so every place is decided by a Match.
_Avoid_: Losers bracket (double elimination's second chance), consolation bracket

**Bracket reset**:
In double elimination, the second grand final, played only when the losers bracket's champion wins the first one: both teams have then lost once, so the second one decides.
_Avoid_: Rematch, second final

**Standings**:
The places of a Tournament's teams, best first, computed from its Matches whenever they are read and never stored; equal teams share a place.
_Avoid_: Ranking, leaderboard (the free-for-all view), table (a group's or the round robin's points table)

### Orders (Concessions)

**Item**:
A single sellable product with a price and description.
_Avoid_: Product

**Item group**:
A bundle of Items sold together as one purchasable unit.
_Avoid_: Bundle, package

**Order**:
An attendee's purchase of Items and/or Item groups, tracked through a status lifecycle (ordered, ready, done, rejected, canceled) plus locked/paid flags.

**Order item**:
A single line (an Item or Item group, with quantity and price) within an Order.

### Access Control

**Permission group**:
The named role every User belongs to exactly one of; it determines which admin routes they may call.
_Avoid_: Role

**Super user**:
A User flagged to bypass all permission checks entirely, regardless of permission group.
_Avoid_: Admin, superadmin
