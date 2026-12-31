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

![The duty rota](../../e2e/visual/__screenshots__/darwin/pages/duty.png)

## During the party

- **Only my shifts** shows a helper their own.
- A shift nobody is assigned to shows **Up for grabs**, so anyone can click **Take**.
- A helper who can't make it clicks **Offer**. Everyone gets a notification, and the shift shows as **Up for grabs**
  until someone clicks **Take** or it starts. **Withdraw** takes the offer back.
- The running shifts are marked **Running now**, the ones that are over **Ended**.
- When someone takes a shift, the previous holder and the `orga` group get a notification.
- The [big screen](./announcements-screen#the-big-screen) can show who is on duty now and next.

## Reminders

A set time before a shift starts, its holder gets a notification with the title, the start time and the note of the shift. The lead time is
the setting **Duty shift reminder before the start (minutes)** (default 15, 0 switches it off, see
[Settings](./settings#notifications)).

- The reminder comes through the quiet hours, so a helper who sleeps in the night is still woken for the shift. Muting
  the duty notifications in the profile still silences it.
- A shift nobody holds, shortly before it starts, notifies the `orga` group and `admin` once.
- If a helper takes the shift after the reminder, the new holder is reminded too, as long as it has not started.
- Moving the start of a shift later makes its reminder come again.
