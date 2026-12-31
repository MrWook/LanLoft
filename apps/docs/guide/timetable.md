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

## Tournaments {#tournaments}

The timetable also lists every [tournament](./tournaments) that has a start and is no longer a draft, with a trophy
in front of its name. You don't add them here: the timetable takes the name and the start from the tournament, so
editing the tournament moves its entry, and its name links to the tournament's page. A tournament has no end, so the
calendar draws it half an hour long. While its check-in is open, it shows **Check-in open**.

**Now & next** and the calendar count a tournament as running while its check-in is open, even before its start, and
otherwise for the half hour from its start. A tournament you start early runs from then on until you finish it, and a
finished one is over, whatever its start; neither shows as next. To keep the tournaments out of the timetable, the calendar subscription and the reminders,
switch off **Tournaments in the timetable** in the [settings](./settings#timetable).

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

- Attendees click **Remind me before it starts** on an entry or a tournament and get a notification shortly before.
  A reminder for a tournament follows its start when you move it, and goes in the **Timetable** area of the
  notifications, like that of an entry. A tournament you start early sends no reminder any more and loses its bell.
- **Subscribe to calendar** gives attendees a link for their phone's calendar app.
- **Now & next** on the home page and on the [big screen](./announcements-screen#the-big-screen) shows what runs right
  now and what comes next.
