# Duty rota

The duty rota plans who does what and when: the entrance desk, the counter, cleaning up. Helpers see their shifts and
can swap them among each other.

**Who can do it:** the `orga` group (and `admin`) plans the shifts. Everyone can see them, offer their own and take
open ones.

## Plan the shifts

1. Open **Party → Duty rota** and click **Add**.
2. Enter a **Title**, e.g. "Entrance".
3. Pick who is **Assigned to** it (type to search), or leave it empty for a volunteer.
4. Set the **Start** and **End**, and a **Note** if needed.
5. Save.

### A series of shifts

For a desk that is staffed all weekend, create the shifts at once instead of one by one (for who may, `dutySeriesCreate`).

1. Click **Add**, enter the **Title**, the **Start** and the **End** of the first shift. Its length is the length of
   every shift of the series.
2. Switch on **Repeat as a series**. The holders are assigned afterwards, so the field is hidden.
3. Leave **Back to back** on for shifts that follow each other, or switch it off and enter an **Interval in minutes**
   (at least 15, the field steps by 15, e.g. a pause between the shifts).
4. Choose how the series ends: with a **Last start** or with a **Number of shifts**.
5. Check the preview, which lists the shifts in the zone of the party, and save.

A series has at most 100 shifts, and its last shift has to end inside the party. The starts and the ends keep their
clock time across the change to and from daylight saving time, so back to back shifts still abut (a shift across the
change lasts an hour more or less). The preview warns when the last shift would end after the party. The shifts are
ordinary shifts afterwards: edit, assign or delete each one.
A shift of a series carries a repeat icon.

**Delete series** (in the row of such a shift, for who may, `dutySeriesRemove`) deletes the shifts of the series that
have not started. If some of them have a holder, a list shows them first and the holders are told once you confirm.
Shifts that have already started stay as single shifts, and the series is gone, so the next party does not get it again.

![The duty rota](../../e2e/visual/__screenshots__/darwin/pages/duty.png)

## Availability

Helpers enter when they can help, so the holder of a shift is easier to find.

- On the tab **Roster**, the card **When I can help** (for who may enter it, `dutyAvailabilityEdit`) takes a
  day, a start and an end per time, in steps of 30 minutes in the zone of the party, with an optional note of up to 100
  characters. **Add a time** adds a row, up to 50. A free text of up to 300 characters says what you prefer. **Save**
  replaces everything you entered before; saving an empty list clears it.
- Times that abut and carry the same note are saved as one. Times that overlap are marked on their row, and times
  outside the party are refused with a message.
- The tab **Availability** shows, per helper, their times as chips and, on a wide screen, as bars over the days.
- In the dialog of a shift, the list of holders is grouped into **Available** (the helper is free for the whole shift),
  **Partly available** and **Others**. The preferences of a helper are shown below the name, and a warning icon marks a
  helper who already holds a shift that overlaps this one.

## During the party

- **Only my shifts** shows a helper their own.
- A shift nobody is assigned to shows **Up for grabs**, so anyone can click **Take**.
- A helper who can't make it clicks **Offer**. Everyone gets a notification, and the shift shows as **Up for grabs**
  until someone clicks **Take** or it starts. **Withdraw** takes the offer back.
- The running shifts are marked **Running now**, the ones that are over **Ended**.
- When someone takes a shift, the previous holder and the `orga` group get a notification.
- When an organizer edits a shift, the helpers it concerns get a notification: the new holder that the shift is
  theirs now, the previous holder that it is not any more, and a holder who keeps it when its start or end moved. A
  change of the title or the note alone tells nobody, and neither is the organizer who edits it.
- The [big screen](./announcements-screen#the-big-screen) can show who is on duty now and next.

## Reminders

A set time before a shift starts, its holder gets a notification with the title, the start time and the note of the
shift. The lead time is the setting **Duty shift reminder before the start (minutes)** (default 15, 0 switches it off,
see [Settings](./settings#notifications)).

- The reminder comes through the quiet hours, so a helper who sleeps in the night is still woken for the shift. Muting
  the duty notifications in the profile still silences it.
- A shift nobody holds, shortly before it starts, notifies the `orga` group and `admin` once.
- If a helper takes the shift after the reminder, the new holder is reminded too, as long as it has not started.
- Moving the start of a shift later makes its reminder come again.

## Next party {#next-party}

Archiving a party moves the duty rota to the next one. Every shift moves by the days between the two start days and
keeps its time of day, also across a change to or from summer time. A single shift keeps its length; the shifts of a
series keep the clock times of their start and end, so a shift that spans the change lasts an hour more or less.

- **Single shifts** come along with title, note, start and end, but **without their holder**: they start unassigned, and
  an offer to swap is gone. Assign them again.
- **A series** is created again as a series and its shifts are generated again. A shift you deleted from the old series
  comes back, since the series is the template.

A single shift that would start on or after the end of the next party is left out. A shift of a series that would end
after the end of the next party is cut, and so are the ones after it. The archive dialog lists what was left out, with its start.
