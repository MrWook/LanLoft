# Check-in and attendees

The check-in page is the list for the entrance desk: who has arrived and who has paid. The attendees page shows
everyone at the party, so attendees can find each other.

**Who can do it:** the `entrance` group (and `admin`).

## At the entrance desk

1. Open **Organisation → Check-in**.
2. Search the attendee by username or nickname.
3. Switch on **Checked in**, and **Paid** once they paid.

**Only those not checked in** hides everyone who has arrived already, so the list gets shorter during the day. Whoever
you check in stays in the list, greyed out with **Undo check-in**, until you change the search, so the next card never
slides under your finger. The search text is selected after each check-in: type the next name right away.

If new accounts need your approval (see [Accounts](./accounts#let-attendees-sign-up)), they wait under **Waiting for
approval** at the top. Approve them right there.

While you are at it, give the attendee a seat: open the [seating plan](./seating#during-the-party), click the seat and
**Assign** it.

![The check-in page](../../e2e/visual/__screenshots__/darwin/pages/admin-check-in.png)

## The attendees page

**Info → Attendees** lists everyone with their seat and the game they play. Attendees search it by name, clan tag,
handle, seat or game. A dot beside each name shows who is around: green online, yellow away, blue playing, red offline
(see [Who is around](./chat#who-is-around)). There is nothing to set up.

![The attendees page](../../e2e/visual/__screenshots__/darwin/pages/attendees.png)

::: details What happens to it after the party
The [archive](./after-the-party) clears **Checked in** and **Paid** of every account, so the next party starts with an
empty check-in list. The accounts themselves stay.
:::
