# Settings, menu and language

The settings hold everything that counts for the whole party: its name and dates, the language, which pages the menu
shows and what the big screen in the hall shows.

**Who can do it:** the `admin` group. The page is **System → Settings**.

![The settings page](../../e2e/visual/__screenshots__/darwin/pages/admin-settings.png)

The page has the tabs **General**, **Menu**, **Database**, **Maintenance**, **Close party** and **Party simulation**.
The sections below that are not about the menu, the database, the maintenance, closing the party or the simulation are
on **General**. **General** and **Menu** each save with their own button, and a dot on either tab marks changes not yet
saved there.

## The party

1. Enter the **Name** of the party.
2. Set **LAN party start** and **LAN party end**. The shopping list uses them to work out how fast things sell.
3. Pick the **Language** of the party. It counts for everyone and starts with German. The buttons and pages follow it
   at once, in every open tab, and so do the rules, the FAQ and the game guides, see
   [Switch the language](./getting-started#switch-the-language).
4. Pick the **Time zone**. Every time on every device shows in this zone. The default is `Europe/Berlin`.
5. Save.

## Menu selection

On the **Menu** tab, under **Menu selection**, tick the pages your party uses. Only these show up in the menu and on
the home page. A party without a shop simply unticks **Order** and **Food runs**. **Settings** stays on, so the page
that switches the others on can always be reached.

## Accounts

**Self registration** and **Approve new accounts** decide whether attendees can sign up themselves. See
[Accounts](./accounts#let-attendees-sign-up).

## Big screen

**Screen panels** and **Seconds per panel** decide what the TV in the hall shows. See
[The big screen](./announcements-screen#the-big-screen).

## Notifications

**Default night from** and **Default night until** set quiet hours, e.g. `02:00` to `09:00`. In that time nobody gets a
push or a chime, unless they set their own hours in their profile. Set both times or neither.

## Integrations

- **Livestream URL:** the address of your stream. See [Livestream](./livestream).
- **Token of the poll agent:** only for a LanLoft hosted online. See
  [Game servers](./game-servers#a-lanloft-hosted-online).

## Maintenance, database and archive

Each has a tab of its own.

- **Maintenance** (tab **Maintenance**) shows the running LanLoft version and whether a newer one exists, and
  downloads or restores a full backup. See [Update](./update) and [Backup and restore](./backup).
- **Export database** (tab **Database**) downloads only the database as a file.
- **Archive party** (tab **Close party**) closes the party after it ended. See [After the party](./after-the-party).

::: details Party simulation
The **Party simulation** tab only shows while the simulation is switched on, or while one still runs. On it, a super
user can start a simulation that checks in fake attendees who take seats, play, order and so on. It is meant for trying
LanLoft out. It changes the party's data, so never run it during a real party. Archiving the party stops it and removes
the simulated data.
:::
