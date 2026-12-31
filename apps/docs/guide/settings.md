# Settings, menu and language

The settings hold everything that counts for the whole party: its name and dates, the language, which pages the menu
shows and what the big screen in the hall shows.

**Who can do it:** the `admin` group. The page is **System → Settings**.

![The settings page](../../e2e/visual/__screenshots__/darwin/pages/admin-settings.png)

The page has the tabs **General**, **Menu**, **Webhooks**, **Maintenance**, **Archive party** and **Simulation**. On
a phone, the arrows next to the tabs reach the ones that don't fit. **General** groups its fields under the headings of
the sections below, from **The party** to **Integrations**. **General** and **Menu** each save with their own button,
which stays disabled until something changed, and a dot on either tab marks changes not yet saved there. Leaving the
page with such changes asks first. When a newer LanLoft is out, a box on **General** names it next to the installed
one, and its button opens **Maintenance**.

When another admin saves the settings or the menu while you edit them, LanLoft keeps your changes and takes the other
admin's values into the fields you didn't touch, and a box says so. **Discard my edits** in that box loads the saved
values.

## The party

1. Enter the **Party name**.
2. Set **LAN party start** and **LAN party end**. Both are needed, and the end can't be before the start (a one-day
   party has both on the same day). The shopping list uses them to work out how fast things sell.
3. Pick the **Language** of the party. It counts for everyone and starts with English. The buttons and pages follow it
   at once, in every open tab, and so do the rules, the FAQ and the game guides, see
   [Switch the language](./getting-started#switch-the-language).
4. Pick the **Time zone**. Every time on every device shows in this zone. The default is `Europe/Berlin`.
5. Save.

## Menu selection

On the **Menu** tab, tick the pages your party uses. An unticked page leaves the menu and the home page, and its link
no longer opens it either. A ticked page of **Organisation** or **System** still shows only to those whose group has its
permission. A party without a shop simply unticks **Order** and **Food runs**. **Settings** stays on, so the page that
switches the others on can always be reached. On a large screen the sections start open. While the selection differs
from the saved one, **Discard changes** next to the save button brings the saved one back.

## Accounts

**Self registration** and **Approve new accounts** decide whether attendees can sign up themselves. See
[Accounts](./accounts#let-attendees-sign-up).

## Big screen

**Big screen panels**, **Seconds per panel** and **QR code in the corner** decide what the TV in the hall shows. See
[The big screen](./announcements-screen#the-big-screen).

## Shop

**Opening hours of the shop** are one or more windows with a **From** and an **Until** time, e.g. `10:00` to `12:00`
and `14:00` to `22:00`. Outside of them nobody can order, and the shop page says when it opens again. A window may run
past midnight (`22:00` to `02:00`), windows must not overlap, and without any window the shop is open all day. The
times are in the time zone of the party. Closing the shop for a while is done at the counter, see
[Closing the shop](./orders#closing-the-shop).

## Home page

**Home page** sets the default order of the sections on the home page, shown to everyone who has not chosen their own.
Drag a section by its handle or move it with the arrows; **Reset to the shipped order** brings back the order LanLoft starts with. Players can
change the order for themselves and hide sections in their profile, and what you set here stays the order of everyone
who has not. A section whose page you switched off on the **Menu** tab is hidden for everyone, whatever the order says.

## Timetable

**Tournaments in the timetable** lists the start of every [tournament](./tournaments) that has one in the
[timetable](./timetable#tournaments), the calendar subscription and **Now & next**, and lets attendees set a reminder
for it. It is on by default. Switched off, the tournaments leave all of these and their reminders are no longer sent;
the reminders attendees set stay and are sent again once you switch it back on.

## Notifications

**Quiet hours from** and **Quiet hours until** set the party's quiet hours, e.g. `02:00` to `09:00`. In that time nobody
gets a push or a chime, unless they set their own quiet hours in their profile. The reminders before a duty shift are the
exception: they come through the quiet hours. Set both times or neither.

**Help request reminder after (minutes)** is how long an open [help request](./help-desk#reminders) waits before LanLoft
reminds the duty; the `orga` group follows after twice as long. The default is 10, up to 120 is allowed, and 0 switches
the reminders off.

**Duty shift reminder before the start (minutes)** is how long before a [duty shift](./duty#reminders) starts its holder
gets a reminder. The default is 15, up to 240 is allowed, and 0 switches the reminders off.

## Chat

**Chat groups for teams and game searches** opens a [chat group](./chat#chat-groups-of-teams-and-searches) for every team
of a [tournament](./tournaments#chat-groups-of-teams) and every [game search](./game-search#chat-group) as soon as it
has a second member. It is off by default. Switching it on creates the chat groups of the teams and searches that exist
already only at their next change (someone joins or leaves, the team is renamed …), not at once.

## Integrations

- **Livestream URL:** the address of your stream. See [Livestream](./livestream).
- **LAN agent token:** only for a LanLoft hosted online. One token serves the agent whichever roles it runs, the game
  servers and the [downloads](./downloads#a-lanloft-hosted-online). See
  [Game servers](./game-servers#a-lanloft-hosted-online). **Generate token** asks first when a token is saved already,
  since a running LAN agent with the old token is refused once the new one is saved.

## Webhooks

A webhook sends the public announcements and the results of the tournaments to a service outside LanLoft, such as a
Discord channel, so whoever is not at the party learns about them too. The tab **Webhooks** lists them; only the
`admin` group sees it (permissions `settingsWebhooksList` and `settingsWebhooksEdit`).

**Add webhook** asks for:

- **Name:** yours, to tell the webhooks apart.
- **URL:** the address LanLoft sends to. It has to start with `https://` and must not hold a user name or password
  (`https://name:password@…`). LanLoft refuses an address that leads into a private network (the LAN, `localhost`,
  …), checked after looking the name up, so the internet has to be reachable when you save; a name that can't be
  looked up is refused too. Each sending checks the address it connects to again.
- **Format:** **Discord** for a Discord webhook, **JSON** for any other service (see below).
- **Events:** **Announcements** and **Tournament results**, both ticked for a new webhook.
- **Active:** an inactive webhook keeps its settings and gets no new events until it is switched on again. Events
  queued for it before it was switched off wait, and go out once it is active again, to its URL and in its format as
  they are then.

The URL of a webhook works like a password, as whoever knows it can post in the channel. The list therefore shows
only a hint of it (the scheme, the host and its last four characters), and editing a webhook keeps the stored URL
while the field is left empty.

### What is sent

- **Announcements:** every announcement to everyone, a scheduled one when it goes out. An announcement to chosen users,
  groups, teams or seats is not public and is not sent.
- **Tournament results:** the podium once a tournament is finished. A correction of a result that keeps the tournament
  finished sends nothing; one that reopens it sends the new podium when it is finished again.

What the [party simulation](#maintenance-and-archive)'s fake attendees announce or finish is never sent.

LanLoft sends each event in the background. When the service doesn't answer or answers with an error, it tries again
after 1, 5 and 15 minutes, four tries in all, each to the URL and in the format the webhook has at that time. When the service asks to wait (status 429 with a `retry_after` in the
body, as Discord sends it, or a `Retry-After` header), LanLoft waits as long as it says without counting a try, up to
three times per event; a 429 beyond that, one that doesn't say how long or one that asks for more than 15 minutes counts
as a failed try.
An event that failed four times stays, and the webhook shows **n failed**: the button lists them with their last error,
and **Clear** deletes them. Archiving the party deletes the events still waiting or failed, the webhooks stay.

The send button of a webhook sends the test message "This is a test message from LanLoft." as an announcement right
away, without retries, and shows what the service answered (the HTTP status, or why there was no answer).

### A Discord webhook

1. In Discord, open **Server settings → Integrations → Webhooks** and click **New Webhook**.
2. Pick the channel the messages go to, and give the webhook a name and an image if you like.
3. Click **Copy Webhook URL**, and paste it into **URL** of a new webhook in LanLoft with the format **Discord**.

An announcement arrives as "New announcement at {party}" with an embed titled "Announcement" that holds its text. A
tournament result arrives as "{tournament} is finished at {party}" with an embed titled with the tournament and its
game, the places as fields (1st, 2nd, 3rd) and the mode below. Discord takes at most 25 fields, so a podium of more teams (many sharing third place in a round robin) shows the first 24 and "+N more". The messages are in English, whatever the party's
language, and no text in them pings anyone (`@everyone` stays plain text).

### The JSON format

LanLoft sends a `POST` with `content-type: application/json` and this body:

```json
{
  "event": "announcement",
  "sentAt": "2026-10-17T20:00:05.000Z",
  "party": "LanLoft 2026",
  "data": { "text": "Pizza is here!", "sentAt": "2026-10-17T20:00:00.000Z" }
}
```

`event` is `announcement` or `tournamentFinished`, `sentAt` the time LanLoft queued the event (a retry repeats it),
`party` the party's name. For an announcement, `data.sentAt` is when it went out. A tournament result looks like this:

```json
{
  "event": "tournamentFinished",
  "sentAt": "2026-10-18T16:30:00.000Z",
  "party": "LanLoft 2026",
  "data": {
    "name": "CS2 Wingman",
    "game": "Counter-Strike 2",
    "mode": "singleElimination",
    "top": [
      { "place": 1, "teamName": "Headshot Heroes" },
      { "place": 2, "teamName": "Rush B" },
      { "place": 3, "teamName": "Eco Round" },
      { "place": 3, "teamName": "Flashbang" }
    ]
  }
}
```

`game` is `null` for a tournament without a game. `top` holds the places 1 to 3, and every team on a shared place, so it
can hold more than three entries (above, two teams share the third place). `mode` is one of `singleElimination`,
`placementElimination`, `doubleElimination`, `groupsPlayoffs`, `ffaRankPoints`, `ffaScore`, `roundRobin` and
`swiss`. Any answer with a 2xx status counts as received; LanLoft doesn't follow redirects.

## Maintenance and archive

Each has a tab of its own.

- **Maintenance** has a card per task:
  - **Version** shows the running LanLoft version and whether a newer one exists. Without internet, usual on a LAN,
    it says that the newest version is unknown. See [Update](./update).
  - **Backup** downloads a full backup, and below it **Database only (SQL)** downloads only the database as an SQL
    file. That file holds no uploads and can't be restored in LanLoft. See [Backup and restore](./backup).
  - **Storage space** shows how much of the disk is free, how much the uploads and the database use, the largest
    files with a link to where each is used (a file nobody uses is marked as unused) and how much free space a full
    backup needs. It warns once the free space runs low. Only admins see it. See
    [The disk is full](./troubleshooting#the-disk-is-full).
  - **Restore**, for super users only, restores a full backup. Download a backup of the current data first.
- **Archive party** archives the party after it ended. See [After the party](./after-the-party).

::: details Party simulation
The **Simulation** tab only shows while the simulation is switched on, or while one still runs, and once shown
it stays until you leave the page. On it, a super user can start a simulation that checks in fake attendees who take
seats, play, chat, order and so on, after confirming the start. It also adds up to four fake game servers (at the
addresses `192.0.2.10` and up) that go up and down and fill with players. It is meant for trying LanLoft out. Every
visitor sees what it creates, so never run it during a real party. Its announcements and tournament results never go
to the [webhooks](#webhooks). Archiving the party stops it and removes the
simulated attendees and game servers with the rest of the party's data.

Run it on a test instance, not on one you are preparing for a real party. When today lies outside **LAN party start**
and **LAN party end** (see [The party](#the-party)), the start moves them to today and two days later. Without an active seating plan it
creates and activates the plan **Simulation**, without a payment method the method **Bar**, and without catalog items
a few drinks and snacks. Neither a stop nor the archive undoes that: set the dates again and delete the plan, the
payment method and the items yourself, or start the real party from a fresh instance or a
[backup](./backup) taken before the simulation.

A chip shows whether it runs, and a line below says when the status was last updated, or that it couldn't be updated.
While it runs, the card counts the actions so far, those the server refused (a normal part of a party, e.g. a seat
already taken) and those that failed, whose reason is in the server log.
While the simulation is switched off, the start stays disabled and the card says why.
:::
