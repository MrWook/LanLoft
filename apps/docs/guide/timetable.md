# Timetable

The timetable shows what happens when: the opening, the tournaments, the dinner, the raffle. Attendees can set a
reminder for an entry or subscribe to the whole timetable in their calendar.

**Who can do it:** the `orga` group (and `admin`).

## Add an entry

1. Open **Info → Timetable** and click **Add**.
2. Enter the **Title** and, if you like, **Details**.
3. Set the **Start day** and **Start time**, and the **End day** and **End time**. The end follows one hour after
   the start until you set it, and has to come after the start.
4. Save.

All times are in the time zone of the party (see [Settings](./settings#the-party)), whatever zone a device is set to.
The calendar shows the days of the party, an entry with a reminder carries a bell.

![The timetable](../../e2e/visual/__screenshots__/darwin/pages/timetable.png)

## Next party {#next-party}

Archiving a party moves its timetable to the next one. Every entry moves by the days between the two start days and
keeps its time of day, also across a change to or from summer time, and keeps its length (so an entry that spans the
change ends an hour earlier or later on the clock). The title and the details come
along, the reminders don't, so attendees set them again. Entries after the end of the old party, such as a teardown on
Monday, move like the rest.

An entry that would start on or after the end of the next party is left out, for instance when the next party is shorter.
The archive dialog lists those entries with their start, so you can add them by hand.

## During the party

- Attendees click **Remind me before it starts** on an entry and get a notification shortly before.
- **Subscribe to calendar** gives attendees a link for their phone's calendar app.
- **Now & next** on the home page and on the [big screen](./announcements-screen#the-big-screen) shows what runs right
  now and what comes next.
