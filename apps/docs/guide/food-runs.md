# Food runs and restaurants

A food run is a group order from outside: someone collects the orders for the pizza place, calls or drives, and brings
the food back. LanLoft collects the orders and adds up who owes what.

**Who can do it:** every attendee can start and join a food run. The `orders` group (and `admin`) manages all runs and
the saved restaurants.

## Start a food run

1. Open **Party → Food runs** and click **Start a food run**.
2. Enter a **Title** and a **Description** (where from, how you pay), and an **Order deadline**.
3. Fill the **Menu** with the dishes and their prices, or **Start from a saved restaurant**.
4. Save. Everyone gets told.

![The food runs](../../e2e/visual/__screenshots__/darwin/pages/food-runs.png)

## Join one

Attendees open the run, pick their dishes and pay **From my balance** (see [balances](./orders#balances-and-cards)) or
**In cash to the host**, then **Save my order**. Leaving the run with dishes not saved yet asks first. The list of the
food runs shows each attendee whether their own share is paid, will be charged from the balance or is still owed in
cash.

## After the deadline

1. **Send the order** and confirm: the run closes for changes and the shares paid from a balance are charged. **Print** gives a list for the phone call.
   On a phone, the host's other actions sit in the **More actions** menu next to **Print**.
2. **Food is here** tells everyone to come and get it.
3. In the summary, **Mark paid** whoever paid in cash. A share marked paid keeps its dishes and payment: the attendee
   can still change the notes, but to change anything else or leave the run, clear the mark first.

**Cancel the run** refunds the balance payments and takes the host's credit for them back, even when that leaves the
host's balance below 0. Cash goes back by hand: after the cancel, the page lists whoever was marked paid in cash with
the amount the host hands back, and what the host has to top up. The message stays until you close it, and the host and
the cash payers are told as well.

![The printed list](../../e2e/visual/__screenshots__/darwin/pages/food-run-print.png)

## Restaurants

**Save as restaurant** keeps the menu of a run for next time. **Save back** updates a saved restaurant with the dishes
of this run. The `orders` group edits and removes them under **Organisation → Restaurants**, which only lists the
saved ones: a new restaurant always starts from a run. A restaurant keeps at least one dish. When someone else saved
the restaurant while you edit it, the dialog says so and keeps your entries; saving again replaces their change.
Restaurants survive the [archive](./after-the-party).
