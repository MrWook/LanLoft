# Seating plan

The seating plan shows the hall with its tables. Attendees pick their own seat, and everyone can see who sits where.

**Who can do it:** the `orga` group draws the plans. The `entrance` group assigns seats at the check-in desk.

## Draw the hall

1. Open **Organisation → Seating plans** and click **Add**.
2. Enter a **Name** and the **Width of the hall** and **Depth of the hall** in meters, e.g. `19.6`.
3. Open the new plan in the editor.
4. Click **Add table** for each table. Set its size and the **Chairs per side**.
5. Drag the tables into place. **More elements** adds areas (like a stage or the counter) and walls.
6. Save.

::: tip Editor shortcuts
Shift-click selects several elements; on a tablet or phone, switch on **Select several** in the corner of the plan, and
every tap adds an element or takes it out. The arrow keys move the selection. **Duplicate** copies a table with its
chairs. Ctrl+Z undoes, Ctrl+Shift+Z redoes (⌘Z and ⇧⌘Z on a Mac). **Discard changes** goes back to the saved plan, and
an undo brings the changes back.
:::

If another organizer saves the plan while you edit it, your save is refused and a banner says so. Your changes stay:
**Save** again to overwrite theirs, or **Load the stored plan** to take theirs (an undo brings yours back).

Every chair gets a number automatically. Change the numbers under **Seat numbers** if your hall uses its own.

![The seating plan editor](../../e2e/visual/__screenshots__/darwin/pages/admin-seating-editor.png)

## Activate the plan

Only one plan is active: the one attendees see.

1. In the list of **Seating plans**, click **Activate** next to the plan.
2. Confirm. **Activating clears every seat**, so do this before attendees pick their seats. Activating the plan that is already active changes nothing.

You can keep several plans, e.g. one per hall you rent.

![The list of seating plans](../../e2e/visual/__screenshots__/darwin/pages/admin-seating.png)

## During the party

- Attendees open **Info → Seating plan**, click a free seat and **Sit here**. Someone who already sits sees **Move
  here** instead, with the seat they leave. **Leave seat** frees a seat again.
- At the check-in desk, the `entrance` group clicks a seat, picks the **Attendee** (by nickname or username, each with
  their current seat) and clicks **Assign**. If they already sit somewhere, the dialog says they move here.
- On a taken seat, the desk clicks **Clear** and confirms **Clear the seat**, which names who is taken off.
- **Find a person or seat** searches the plan and marks the result in blue; picking it again centres it once more.
- The legend below the plan explains the colours: free, taken, your seat and found.
- To zoom, hold Ctrl (⌘ on a Mac) and scroll, or use the buttons; on a phone, move and zoom with two fingers, so one
  finger still scrolls the page.
- **Clear every seat** below the list of plans frees all seats at once; it names how many seats are taken and is
  greyed out while none is.

### Help requests on the plan

Whoever may take [help desk](./help-desk) requests sees them on the plan: a red ring around the seat of a request
nobody has taken, a yellow ring for one that is being handled, with a number when several requests come from one seat.
A closed request leaves no ring. Click the seat to read the requests and **Take it** there. The switch **Show help
requests** in the legend hides the rings; the browser remembers the choice. Attendees and the big screen show no rings.

![The seating plan](../../e2e/visual/__screenshots__/darwin/pages/seating.png)
