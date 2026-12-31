# After the party

When the party is over, archive it. LanLoft saves a recap in the Hall of Fame, empties the data of the party and sets
up the next one. Users, games, seating plans and the shop stay.

**Who can do it:** the `admin` who set LanLoft up. Another group needs the permission "Archive a party and set up the
next one".

## Before you archive

- **Pay out the balances** at the [counter](./orders#balances-and-cards), settle unpaid orders and finish or cancel the
  open ones (ordered or ready). The archive deletes open money, and an open order counts as open money too.
- **Hand back lent things** from the [notice board](./board).
- Look at **Party → Recap**: below the Hall of Fame of the past parties, **This party so far** shows it as the
  archive will store it.
- Archive once the attendees have stopped using LanLoft. What somebody writes while the archive runs (a chat message, a
  vote, an order) waits until the archive is done and then counts for the next party or fails with an error, and if
  the archive itself fails, nothing is changed and you can start it again.

## Archive

1. Open **System → Settings**, then the tab **Archive party**, and click **Archive party**.
2. Enter the **Name**, **Start** and **End** of the next party. The name starts as the current one, the days start
   empty.
3. If money is still open, confirm with **I know this money is deleted by archiving.**
4. Type the name of the current party under **Name of the current party** to confirm, and click **Export and archive**.

The [timetable](./timetable#next-party) and the [duty rota](./duty#next-party) move to the next party on their own, so
you don't enter them again. When the archive is done, the dialog stays open and shows how many entries and shifts came
along, and which were left out.

LanLoft first downloads the database as an SQL file (`lanloft-<date>.sql`), then archives. That file is a copy of the
database for your records, not a backup: LanLoft can't restore it, so take a full [backup](./backup) under
**Maintenance** before you archive.

![The recap](../../e2e/visual/__screenshots__/darwin/pages/recap.png)

The recap also carries the averages of the feedback's star ratings. Only those who may read the feedback see them.

::: details What goes and what stays
**Deleted:** the tournaments, orders and balances, food runs, polls, announcements, game searches, taken seats, who
played what, the reminders of the timetable, feedback, the help desk's requests, the notice board, the holders of the duty shifts and the
availability of the helpers, the chat messages, chat groups and direct messages, and the history of the game servers. Every account's **Checked in** and
**Paid** is cleared, and so is every **do not disturb**. The attendees and game servers of the [party simulation](./settings#maintenance-and-archive) are
deleted too.

**Moved to the next party:** the timetable and the duty rota, see [Timetable](./timetable#next-party) and
[Duty rota](./duty#next-party).

**Kept:** users and permission groups, games and game guides, the tournament templates, the rules and the FAQ, downloads, seating plans, game
servers, the chat rooms (empty), the shop's items and payment methods, the cards, restaurants, sponsors and the
settings.

The recap keeps the numbers and the winners. Its money (revenue, open balances) shows only to those who may see the
orders report, and the clicks on the sponsors' links only to those who may open the sponsors page. The clicks of the
sponsors start at 0 for the next party. The recap also lists the ten most fetched downloads with their counts, shown
only to those who may edit downloads, and the download counts start at 0 as well.
:::

![A party in the Hall of Fame](../../e2e/visual/__screenshots__/darwin/pages/recap-party.png)

## Shut down

```sh
docker compose stop    # stops LanLoft; docker compose up -d --wait starts it again
```

`docker compose down` also removes the containers; the data stays. `docker compose down -v` deletes **everything**,
including the database. Take a [backup](./backup) first.
