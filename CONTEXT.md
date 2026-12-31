# LanLoft

LanLoft is a companion web app for running LAN parties: it catalogs games and server status, schedules the event, shows attendees who's playing what, runs polls, tournaments, seating, a board, a help desk and a duty rota, sells at the counter and organizes food runs, and archives each party with its recap, all gated behind a permission-group access model.

## Language

### Playing / ETI Tracker

**ETI**:
The LAN-party launcher on the attendees' machines that tells LanLoft which game a machine plays. Two sources feed the Playing page: the old ETI launcher, which calls LanLoft itself, and the lan-server of the current launcher, whose database LanLoft copies.
_Avoid_: Client, agent (the LAN agent)

**Player**:
One machine or account of one source, keyed by a hardware Hash (old launcher) or the lan-server's uid. A person who uses both sources is two Players.
_Avoid_: Machine, attendee

**Hash**:
The anonymous, stable identifier of a machine of the old launcher, the SHA-1 of a fixed set of its hardware fields.
_Avoid_: Machine ID, fingerprint

**Game session**:
One game a Player played, from its start to its end; a session without an end is what the Player is playing now. It is ended, never reopened, by the next game, the launcher or an admin.
_Avoid_: Playing record, activity

**Player link**:
The claim of a User that a Player is theirs ("That's me"); a Player is never matched to a User automatically.

**Launcher setting**:
One key/value line of the `launcher.ini` that LanLoft serves to the ETI launchers, edited under System → Launcher. Nine base keys are always there and can't be deleted; the admin may add keys of their own.
_Avoid_: Launcher config, ini setting

### Game Catalog

**Game**:
The canonical catalog entry for a known game — its display name plus the identifiers used to look up its live server status and match ETI playing reports.

**Game information**:
A per-language descriptive content page about a Game, distinct from its catalog entry.
_Avoid_: Game description, game details

**Game follow**:
A User's wish to hear about a Game: a notification, under the Notification area game follows, when a Game search for it is created or a Tournament of it opens its sign-up. Set per Game of the games list, never automatic.
_Avoid_: Subscription, watch

**Game server**:
A configured, addressable server instance for a Game, marked as either official/curated or community-run.
_Avoid_: Server

**Game server info**:
The live, polled status snapshot of a Game server — current map, connected players and bots, capacity.
_Avoid_: Server status

**Custom server**:
A Game server that is shown as entered and never polled, so its status is always unknown.

**LAN agent**:
A small Node script on a machine in the LAN for a LanLoft hosted online, authenticated by the agent token of the settings. Its poll role polls the Game servers and reports the results; its downloads role keeps a copy of the Downloads and serves it in the LAN. The Poll agent is the LAN agent with the poll role.
_Avoid_: ETI, client

**Game search**:
An open "looking for group" request for a Game that other attendees can join, tracked through a status of open, running, or done.
_Avoid_: LFG, matchmaking

### Scheduling & Content

**Timetable**:
An entry in the LAN party's schedule: a titled activity with a start and end time.
_Avoid_: Schedule, agenda, event

**Home section**:
One movable block of the home page, such as now/next or the tournaments; the announcements always come first and the sponsors always last.
_Avoid_: Widget, tile, card (the profile's cards)

**Home layout**:
A User's hidden Home sections and their own order of them.
_Avoid_: Dashboard

**Default order**:
The order of the Home sections the admins set, which a User without an order of their own follows.

**Seating plan**:
A drawing of one hall: its tables, areas and walls (Elements) and the Seats along the tables.
_Avoid_: Seat map, floor plan

**Seat**:
One place at a table of a Seating plan, on one side of it, which a User occupies (an Occupant).
_Avoid_: Spot, place (a position in the Standings)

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

**Download category**:
A named section of the downloads page that the organizers order. A download has at most one; those without one are listed last under "Other", which is no category.

**Must-have**:
A download that every attendee should have before the party. It is listed first with a badge and named at the sign-up.

**Feedback**:
A message, ratings or both that an attendee submits, tied to the IP and username they submitted it under.

**Rating**:
One attendee's value from 1 to 5 for one of the four scales of a Feedback (food, network, organisation, overall). The orga sees the average per scale.
_Avoid_: score, vote

**Sponsor**:
A sponsor of the party with a logo and an optional link, shown in its set position.

**Big screen**:
The chromeless public page `/screen` for a TV or projector in the hall; it shows only what a guest may see.
_Avoid_: Beamer, TV page

### Party life

**Party**:
An archived LAN party: archiving stores its name, dates and Recap and wipes the party data, so the next one starts empty.
_Avoid_: Event, season

**Recap**:
The numbers and highlights of an archived Party, stored with it; the money figures are shown only to who may see them.
_Avoid_: Statistics, summary

**Announcement**:
A message the orga sends to everyone or to chosen Users, Tournaments, Permission groups, Seating plans, seating tables, seating areas or Games, as a push and in the app; a Scheduled announcement goes out at a set time.
_Avoid_: Broadcast, news

**Webhook**:
A receiver outside LanLoft (a Discord channel or any service that takes JSON) that the admins set up in the settings to get the public Announcements and the results of the Tournaments; its URL is a secret.
_Avoid_: Integration, hook, callback

**Delivery**:
One event on its way to one Webhook, tried up to four times; one that failed every try stays as failed until an admin clears it.
_Avoid_: Message, job

**Takeover**:
An Announcement to everyone that holds the big screen for 30 seconds to 10 minutes with its message in large type and a chime, until it runs out or the orga ends it; a newer Takeover replaces the running one.
_Avoid_: Popup, alert

**Notification area**:
One of the topics a push belongs to (orders, tournaments, game search, seating, board, game servers, timetable, help desk, food runs, duty, account, announcements, chat, game follows), which a User can mute; their Quiet hours hold back pushes at night.
_Avoid_: Channel, category

**Board post**:
A note on the attendees' board: lost, found, offer, wanted or lend. A lend post can be borrowed by another User until it is given back.
_Avoid_: Listing, ad

**Help desk ticket**:
A request for help (hardware, network, supplies, other) that a helper claims and closes.
_Avoid_: Issue, support case

**Duty shift**:
A task of the duty rota with a start and an end, assigned to a User, who can offer it so another one takes it.
_Avoid_: Job, slot

**Party simulation**:
A mode a super user starts to try LanLoft out, in which fake attendees check in, take seats, play, order and so on.
_Avoid_: Demo, load test

### Poll

**Poll**:
A question posed to attendees with an expiry and a flag for whether more than one Poll item may be selected.

**Poll item**:
One selectable entry belonging to a Poll; the UI calls it a choice ("Add choice", de "Auswahl").
_Avoid_: Poll option, answer

**Poll vote**:
A vote for a Poll item, cast by a logged in User. A User votes once per Poll (on several items at once if it allows more than one), the vote is final.

### Tournaments

**Tournament**:
A competition run in one of eight modes (single elimination, elimination with placements, double elimination, groups + playoffs, round robin, Swiss, free for all by rank points or by in-game score), going from draft through registration and an optional check-in to running and done.
_Avoid_: Bracket (only the elimination Matches of a Tournament, which may have several), cup, league

**Tournament template**:
The settings of a Tournament kept for later: name, game, mode, team sizes, texts, settings and a start given as minutes after the party's start, not as a date. It outlives the archive of a party, so the next party creates its Tournaments from it. A removed game leaves the template without one.
_Avoid_: Preset, blueprint, copy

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
A Match that finishes on its own instead of being played: once the Matches feeding it are done, it holds no more teams than move on, so they all move on at once. In a Swiss round with an odd number of teams, the last team of the table without one so far gets the Bye, which counts as a win. A team that drops out does not make a Bye: an admin enters a result in which it loses, or, in a Swiss round, takes the team out (Withdrawn team).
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

**Swiss round**:
One round of a Swiss Tournament: every team meets a team with the same points or close to them that it has not met yet, paired from the table once the round before is done. A win counts 1, a draw ½ (only a Swiss round allows one), a loss 0.
_Avoid_: Group stage, matchday

**Buchholz**:
The tiebreak of the Swiss table: the sum of the points of a team's opponents. Ties after it go to the median Buchholz (without the best and the worst opponent), then Sonneborn-Berger (the points of the beaten opponents, half of those of a draw), then the Seed.
_Avoid_: Strength of schedule, SoS

**Top cut**:
The single elimination the best 2, 4 or 8 teams of the Swiss table play after the last Swiss round, seeded by the table; it decides the first places.
_Avoid_: Playoffs (the knockout of groups + playoffs), final round

**Withdrawn team**:
A Tournament team an admin took out of a running Swiss Tournament: its open Match goes to the opponent, it is drawn no more, and each round it misses counts as a loss.
_Avoid_: Disqualified, dropped (alone), forfeit

**Standings**:
The places of a Tournament's teams, best first, computed from its Matches whenever they are read and never stored; equal teams share a place, except in Swiss, whose tiebreaks decide every place.
_Avoid_: Ranking, leaderboard (the free-for-all view), table (a group's or the round robin's points table)

### Orders (Concessions)

**Item**:
A single sellable product with a price and description.
_Avoid_: Product

**Item tag**:
A fixed diet (vegetarian, vegan), content (caffeine, alcohol) or allergen mark on an Item. An Item group carries the tags that follow from its Items.
_Avoid_: Label, category

**Item group**:
Several Items sold together as one purchasable unit; "bundle" in the UI and the docs, Item group in the code (`itemGroups`).
_Avoid_: Package, combo

**Order**:
An attendee's purchase of Items and/or Item groups, tracked through a status lifecycle (ordered, ready, done, rejected, canceled) plus locked/paid flags.

**Order item**:
A single line (an Item or Item group, with quantity and price) within an Order; a snapshot that keeps its name, price and contents when the catalog changes.

**Discount**:
A lower price for everyone on chosen Items, Item groups or Item tags, a share off or a fixed price, between a start and an end and optionally only in a daily window; an Order item keeps the list price next to the price charged.
_Avoid_: Promotion, coupon (a sale is one at the counter)

**Payment method**:
How an Order is paid: manual (cash or whatever the counter takes) or balance.

**Balance**:
A User's prepaid money, the sum of their balance transactions: top-ups and payouts at the counter, payments and refunds of Orders, and the bookings of Food runs.
_Avoid_: Credit, wallet

**Card**:
The NFC card linked to a User, one to one, with which the counter finds them to sell on their Balance.
_Avoid_: Badge, chip

### Food runs

**Food run**:
A shared order from one restaurant that a host starts with a menu, often from a saved Restaurant, and a deadline; attendees add their lines and pay from their Balance or in cash, and the host orders and hands out the food.
_Avoid_: Group order, delivery

**Restaurant**:
A saved restaurant with its menu that a host starts a Food run from; unlike the runs, it survives the archive of a Party.

### Chat

**Chat room**:
A conversation everyone who may read the chat reads and writes in, set up and renamed by the staff and kept across parties; its name is stored as typed and shown as it is. Emptied, not deleted, when a Party is archived.
_Avoid_: Channel

**Chat group**:
A conversation of several attendees that one of them makes and the others are added to, named and owned by its creator. Belongs to one Party and goes with it.
_Avoid_: Channel, group (alone: a Permission group, a Game search group and a Tournament team are other things)

**Direct message**:
A conversation of exactly two attendees, one per pair, started by picking a user. Belongs to one Party and goes with it; a block of either user ends it for new messages.
_Avoid_: DM (in UI texts), private message

**Conversation**:
The common word for a Chat room, a Chat group or a Direct message, as the code names the table and the routes. Another feature may own one and set its members through a service.
_Avoid_: Channel, thread

**Chat message**:
One text of at most 4000 characters in a Conversation, which its author may edit and delete and others may react to, reply to or mention a user in. A deleted one stays as a placeholder.
_Avoid_: Post, comment

### Access Control

**Permission group**:
The named role every User belongs to exactly one of; it determines which protected routes they may call, the attendees' ones as well as the admin ones. Every group also holds what the `user` group holds.
_Avoid_: Role

**Super user**:
A User flagged to bypass all permission checks entirely, regardless of permission group.
_Avoid_: Admin, superadmin

**View**:
An admin sees and uses the app with the permissions of one Permission group (never more than their own), with a bar on every page until they exit; what they change is saved under their own name, and the Audit log marks the entries "as" the group. Started and ended by the admin with the `viewAsGroup` permission; the `admin` group can't be viewed.
_Avoid_: Impersonation, switch user, preview, view as user (it is a group, never a User)

**Self registration**:
A visitor creates their own account from the login while the setting is on; the big screen's QR code then leads to it (`/?signUp=1`).
_Avoid_: Registration (a Tournament's is a sign-up of a team), sign-up (the Tournament term)

**Audit log**:
The record of who changed what through a protected route, with secrets redacted, kept for a year and not wiped with a Party.
_Avoid_: History, activity log
