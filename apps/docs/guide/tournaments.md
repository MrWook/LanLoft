# Tournaments

LanLoft runs the tournaments of the party from the sign-up to the final: attendees form teams, the brackets fill
themselves, and the players report their results.

**Who can do it:** the `tournaments` group (and `admin`). Attendees sign up and report results themselves.

## Create a tournament

1. Open **Play → Tournaments** and click **Add**.
2. Enter the **Name**, pick the **Game** and the **Mode** (see below) and when it **Starts**.
3. Set the **Players per team** (1 for a tournament of single players) and, if you like, a **Minimum players per team**
   and a **Maximum number of teams**.
4. Add a **Description** and the **Rules** (in Markdown).
5. Under **Settings**, set what the mode offers: best of how many games, a third place match, the groups, the points,
   the rounds and the top cut of a Swiss tournament.
6. Save. The tournament starts as a **Draft**, which only your team sees.

Once it is no longer a draft, its start shows in the [timetable](./timetable#tournaments), the calendar subscription and
**Now & next**, with a link to its page; moving the start moves it there too. Attendees can set a reminder for the start
there, and the players of its teams get one without asking, unless you start the tournament early. **Tournaments in the timetable** in the
[settings](./settings#timetable) turns this off.

## Templates

A template keeps a tournament's settings, and unlike the tournaments it survives the [archive](./after-the-party) of a
party, so next year's tournaments are a few clicks.

- **Save one:** open the tournament, choose **Manage → Save as template** and enter a name. The name must be new. The
  template remembers when the tournament starts as the time after the start of the party, so a tournament that starts
  two hours into the party starts two hours into the next one. A start more than a week from the party's start isn't
  remembered.
- **Use one:** in the dialog of **Add**, pick the **Template** at the top. It fills the form, and you can still change
  everything. The **Starts** field stays empty if the template has no start or the party has none set. If the template's
  game was removed, pick another one.
- **Rename or delete:** the list of templates below the tournaments does that. Tournaments made from a template don't
  change when you delete it.

The list shows the tournaments with an open sign-up first, then the running ones, the drafts (only for your team) and
the finished ones. A start time is given in the party's time zone. If a tournament can't be loaded, its page says so
and offers to try again.

![The tournaments](../../e2e/visual/__screenshots__/darwin/pages/tournaments.png)

::: details The modes

- **Single elimination:** whoever loses is out.
- **Elimination with placement matches:** those who lose play on for the remaining places.
- **Double elimination:** a team is out after its second loss. If the team from the losers bracket wins the grand final,
  both have lost once and a second grand final (the reset) decides.
- **Groups and playoffs:** round robin in groups, then the best play a knockout bracket.
- **Free-for-all with points per rank:** many teams per match (racing, battle royale), points for each rank in a match.
- **Free-for-all by score:** like above, but the score of the game counts.
- **Round robin:** everyone plays everyone.
- **Swiss system:** a few rounds in which every team meets a team with the same points that it hasn't played yet. The
  table decides, or, with a **Top cut**, the best teams play a knockout after the last round (see
  [Swiss tournaments](#swiss-tournaments)).
  :::

## Run it

A tournament moves through **Draft → Sign-up open → Check-in → Running → Finished**. The **Manage** menu of the
tournament moves it on:

1. **Open sign-up**: attendees **Sign up**, **Create team** or **Join** a team.
2. **Open check-in** (optional): shortly before the start, teams click **Check in**, so you know who is really there.
3. **Seeding**: order the teams, or **Shuffle** them.
4. **Start tournament**: LanLoft draws the bracket from the complete (and checked in) teams.

**Add team** adds a team yourself, e.g. for a guest without an account. **Back to draft** and **Reset** undo a step;
**Back to draft** asks first, since attendees then no longer see the tournament. The teams and their check-ins stay.
After **Reset**, a team that lost players during the tournament (an account was deleted) has to check in again, and a
team left without players is removed.

A team with fewer players than the minimum is marked **Incomplete** and says how many it needs; it isn't drawn into the
bracket. Until the tournament starts, the **Matches** and **Standings** tabs are off, and the page says they follow
once it starts.

![A bracket](../../e2e/visual/__screenshots__/darwin/pages/tournament-bracket.png)

## Swiss tournaments

A Swiss tournament suits many teams and little time: nobody is out after a loss, yet it needs far fewer rounds than a
round robin.

- **Rounds:** leave the field empty and the tournament plays as many rounds as it takes to leave one team without a
  loss (3 for 8 teams, 4 for 16), never more than each team has opponents. A set number is checked against the teams at
  the start.
- **Pairing:** the first round pairs the upper half of the seeds with the lower half (seed 1 against 5 of 8). Once every
  match of a round has its result, the next round is paired from the table: teams with the same points, best first,
  and never two teams that already met if it can be avoided. With an odd number of teams, the last team of the table
  that hasn't had one gets a bye, which counts as a win.
- **Draws:** only a Swiss round allows a draw. A win counts 1 point, a draw ½, a loss 0.
- **The table:** the **Standings** order the teams by points, then by **Buchholz** (the points of their opponents), the
  median Buchholz (without the best and the worst opponent), Sonneborn-Berger (the points of the opponents they beat,
  half of those they drew against) and finally the seed, so every place is decided. The table shows the round results
  and the tiebreaks next to the points.
- **Top cut:** with a top cut of 2, 4 or 8, the best teams of the table play a single elimination after the last
  round, seeded by the table. They take the first places, the others keep their place in the table.
- **Correcting a result:** correcting a round that the next one was already paired from pairs the next one again, as
  long as nothing of it has a result. Once a later match has one, the correction is refused.
- **Drop out:** if a player has to leave, **Drop out** on the team in the **Teams** tab takes it out after asking. Its
  open match of the running round goes to the opponent as a 1:0 forfeit, even when a result was already reported or
  disputed, it isn't paired any more, and every round it misses counts as a loss. Only a team of a running Swiss round
  can drop out, not during the top cut.

![A Swiss tournament](../../e2e/visual/__screenshots__/darwin/pages/tournament-swiss-standings.png)

## Chat groups of teams

With **Chat groups for teams and game searches** on in [the settings](./settings#chat), a team gets a
[chat group](./chat#chat-groups-of-teams-and-searches) once it has a second member. Players who join or leave the team,
or whom you add or remove, join or leave it too, and renaming the team renames the chat group. A tournament of single
players (1 player per team) has none. The chat groups of teams that exist when the setting is switched on follow at the
team's next change, and a removed team or a finished tournament keeps its chat group until the archive. A player who
left it isn't added again.

## During the party

- Players **Report result** of their match, and the other team clicks **Confirm** or **Dispute**. A disputed result is
  yours to settle with **Enter result**. If you play in the match yourself, you answer like any player first; the form
  to set the result yourself opens with **Correct result**.
- The banner at the top of a running tournament tells a player what to do next: report the result, confirm or dispute
  the other team's, or wait for them or for you to decide. Once the team has no match left, it says so, and at the end
  the place the team finished on.
- Under the opponent's name, the banner and the match dialog say where the opposing team's captain sits ("Captain at
  A1") and link to the seat on the seating plan. A captain without a seat, or without an active seating plan, shows no
  line.
- On a phone the bracket starts at the own team's match, and a fade at the edge shows that it goes on to the side. The
  own team is marked with a bar.
- You can give each match a **Server**, so the teams know where to play. Saving it keeps the match dialog open, with a
  result you were typing.
- **Show on stream** in the dialog of a match marks it for the [stream overlays](./livestream#overlays-for-obs), and
  **Take off stream** clears it.
- Attendees see their next match on the home page under "Your next match", and get a notification when it's ready.
- An announcement to all players of a tournament goes through [Announcements](./announcements-screen).

![The standings](../../e2e/visual/__screenshots__/darwin/pages/tournament-standings.png)
