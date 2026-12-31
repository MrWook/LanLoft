# Announcements and big screen

Announcements reach every attendee at once: "Dinner is ready", "The CS2 final starts in 10 minutes". The big screen is
a page for a TV or projector in the hall that shows what is going on.

**Who can do it:** the `orga` group (and `admin`). The big screen's settings need the `admin`.

## Announcement room

An announcement to everyone can also land in the chat. Pick a read-only [chat room](./chat#read-only-rooms) as
**Announcement room** in **System → Settings** (group Chat), and every announcement to everyone is posted into it as a
chat message from whoever sent it, scheduled and repeating ones included. Announcements to picked recipients are not
posted. Leave the field on **None** to post nothing. A chat room that becomes writable again or is deleted is dropped
from the setting. The field shows for everyone who may manage the chat rooms.

## Send an announcement

1. Open **Organisation → Announcements** and click **Add**. The dialog **Send announcement** opens.
2. Type the message.
3. Pick the **Recipients**. Leave all recipient fields empty to reach everyone. You can also pick the players of a
   tournament, a permission group (e.g. all `orga` members) or everyone seated in a seating plan. Narrower still:
   **Seating tables** reaches who sits at a table, **Seating areas** reaches who sits at the tables whose middle lies
   inside the area (a table whose middle lies on a border shared by two areas counts for both), and **Games** reaches who ETI shows playing the
   game at the moment the announcement goes out. Only players linked to a user are reached that way (see
   [Who is playing](./eti)), and a game without an ETI id is not listed. The tables and areas are those of the
   active seating plan. An area is named by its label, else by the seats of its tables (`C1–C8`), else `#` and its
   number.
4. Switch on **Take over the big screen** to fill the whole big screen with the message, and pick how long: 30
   seconds, 1, 2, 5 or 10 minutes. It only works for an announcement to everyone, so the switch is off and disabled as
   soon as you pick recipients.
5. Pick a **Send time**, or leave it empty to send it now.
6. For a later send time, pick **Repeat**: **Daily** (at the same time of day) or **Every few hours** (1 to 23). It
   repeats until **Repeat until**. Leave that empty to repeat until the end of the party, which the field's hint
   names; it follows later changes of the party dates, and no send is made at that end. A time you type is the last
   one that may send. Each send replaces the previous one, so attendees see only the newest on the home page. A
   repeat needs the end of the party (**System → Settings**) or its own end.
7. Send. The button says what happens: **Send to everyone now**, **Send now** to the picked recipients, or **Schedule
   for** the picked time.

A scheduled announcement works out its recipients at the set time, not when you save it: who sits at a table or plays
a game then is who gets it.

A takeover that is running shows its end time in the list. Click **End takeover** on its row to give the screen back
before the time is up.

A sent announcement lists its first five recipients and counts the rest; hover the cell for all of them.

The list shows what is **Pending** and what was **Sent**. A pending announcement can be changed, deleted or sent with
**Send now**; for a repeating one that uses up the upcoming send, and the series goes on with the one after.
**Use as template** copies the message of a sent one into a new announcement.

A scheduled announcement that could not go out within 15 minutes of its time, because LanLoft was down or an older
backup was restored, is not sent late: a repeating one goes on with its next send, a one-time one (and the last send
of a series) stays in the list, marked **Missed, not sent**. Edit it to give it a new time, send it with **Send now**
or delete it. For the same reason a pending announcement can't be saved with a time more than 15 minutes in the past; use
**Send now** instead.

![The announcements](../../e2e/visual/__screenshots__/darwin/pages/admin-announcements.png)

::: details Who gets a planned announcement
LanLoft works out the recipients when it sends, not when you write it. Someone who joins the tournament in the meantime
gets it too.
:::

## Push notifications

A new announcement shows in a strip at the top of LanLoft, and the newest ones stay on the home page. Attendees can also
get them as a notification on their phone or PC, even with LanLoft closed. Each attendee picks what to get under
**Profile → Notifications**, which lists the kinds of notifications of the pages they can open, and can set quiet
hours for the night; the reminder before a [duty shift](./duty#reminders) comes through them. Attendees can also
[follow a game](./games#following-a-game) to hear when a game search or a tournament of it opens.

Push notifications need LanLoft to run over **HTTPS**. Browsers don't allow them over plain `http://` (except on
`localhost`). The keys need no setup: LanLoft makes them on its first start and keeps them in the database. A
[backup](./backup) brings them along, so attendees who turned notifications on keep getting them after a restore.

::: details Your own keys
To use keys of your own, add all three to the `.env` and run `docker compose up -d --wait` again. They then win over the
generated ones. Generate a pair with `npx web-push generate-vapid-keys`.

```sh
VAPID_PUBLIC_KEY=<public key>
VAPID_PRIVATE_KEY=<private key>
VAPID_SUBJECT=mailto:orga@example.com
```
:::

A LAN party without internet or HTTPS works fine without it: the strip and the home page still show the announcements.

## The big screen

The big screen is the page `/screen`, e.g. `http://192.168.1.10/screen`. It needs no login. It shows one panel after
the other.

1. Open **System → Settings** and scroll to the big screen.
2. Pick the **Big screen panels** in the order they should show: Now and next, Announcement, Tournaments, Who plays what,
   Livestream, Duty rota, Poll, Seating plan, Sponsors, QR code, and after them your own panels by their title (see
   [Custom panels](#custom-panels)). A panel without content is skipped, the QR code panel never is.
3. Set the **Seconds per panel** (5 to 300).
4. Switch on **QR code in the corner** to show a small QR code at the bottom right of every panel except the livestream, or add the QR
   code panel, or both. Guests scan it with their phone to open LanLoft. While self registration is on (see
   [Accounts](./accounts#let-attendees-sign-up)), the code leads to the sign-up dialog (`/?signUp=1`) and the text says
   "Sign up for the party".
5. Save, then click **Open big screen** on the PC connected to the TV and switch the browser to full screen (F11).

![The big screen](../../e2e/visual/__screenshots__/darwin/pages/screen.png)

The screen fits itself to any display, a 16:9 TV as well as a 4:3 or portrait one. A long panel shows the first entries
and a "+n more" line. The poll panel names the address where attendees vote. When the screen loses its connection to
LanLoft, it keeps showing the last content and marks it with "Offline since" and the time in the top corner.

### Custom panels

A custom panel shows what the fixed panels don't: the Wi-Fi password, the rules of the night, a sponsor's raffle. Under
**Custom panels** in the big screen settings, click **Add custom panel** and fill in:

- **Title:** the small heading at the top of the panel, and its name in the **Big screen panels** list.
- **Text:** Markdown, written in the same editor as the FAQ. A short text shows large, a longer one smaller; what does
  not fit fades out at the bottom.
- **Image:** a PNG, JPEG or WebP. Alone it fills the panel; with a text it sits on the left and the text on the right.
- **Show from** and **Show until:** the time window, in the time of the browser you edit it in. Leave a side empty to
  keep it open. Outside the window the panel is skipped, like an empty one.

A new panel does not show by itself: pick it in **Big screen panels** and save. Deleting a panel takes it out of the
rotation as well. Archiving the party deletes the custom panels and their images. The panels have no permission of
their own: whoever may change the settings adds, edits and deletes them.

The panels on show are public: the big screen is logged out, so anyone who opens LanLoft's address can read a panel
picked in **Big screen panels**, its text, image and window, from the moment its window starts until it ends. A panel
that is not picked, one whose window has not started yet and one whose window ended stay hidden; only the settings page
lists them. Keep what only the hall may see, a password for instance, in a window that starts with the party.

![A custom panel with an image and a text](../../e2e/visual/__screenshots__/darwin/pages/screenCustomMixed.png)

### Takeover and sound

While a takeover runs, the big screen shows only the message, large, on the theme colour, with a bar at the bottom that
runs down to its end. Then the screen carries on with the next panel. A screen that is opened or reloaded in the middle
of a takeover shows it for the time that is left. A newer takeover replaces the running one.

A takeover plays a short chime. Browsers only allow sound after a click on the page, so click once anywhere on the big
screen after you open it. Until then a note in the corner says "Click to enable sound".

::: warning The screen goes dark
Over plain `http://` the browser cannot keep the display awake. Turn off the display's sleep in the operating system of
that PC.
:::
