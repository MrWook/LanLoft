# Before the party

Work through this list in the weeks before the party. Each step links to the page that explains it.

## At home

- [ ] [Install LanLoft](./getting-started) and log in as `admin`.
- [ ] [Pick the language](./getting-started#switch-the-language) of the pages and of the rules if you don't want
      English.
- [ ] Enter the party's name, dates and time zone under [Settings](./settings).
- [ ] Choose which pages show up in the menu, under [Settings](./settings#menu-selection).
- [ ] Create the accounts of your helpers and put them into [permission groups](./accounts).
- [ ] Decide how attendees get an account: you create them, or they [sign up themselves](./accounts#let-attendees-sign-up).
- [ ] Write the [rules and the FAQ](./rules-faq). Replace the example rules of your language.
- [ ] Add the [timetable](./timetable), the [games and game guides](./games), the [downloads](./downloads) and the
      [sponsors](./sponsors).
- [ ] Draw the hall in the [seating plan](./seating).
- [ ] Set up the [shop](./orders) if you sell food and drinks.
- [ ] Plan the [duty rota](./duty) for your helpers.
- [ ] Add the [tournaments](./tournaments), so attendees can sign up early.
- [ ] Pull the images, so the party needs no internet (see below).
- [ ] [Back up](./backup) once and try the restore, so you know it works.

## Pull the images at home

Run `docker compose pull` while you still have internet. After that, LanLoft runs without a connection.

`LANLOFT_VERSION` in `.env` names the release. Keep it at a fixed version (not `latest`), so the party runs exactly
what you tested at home.

## On site

- [ ] **Give the machine a fixed address** in the LAN: a static IP, or a DHCP reservation in the router. The attendees
      and the ETI clients use this address all weekend.
- [ ] **Open port 80** in the machine's firewall. On Windows, allow Docker Desktop through the Windows Defender
      Firewall for private networks.
- [ ] Open the address from another PC to check it works.
- [ ] Set up [ETI](./eti) and the [game servers](./game-servers).
- [ ] Put the [big screen](./announcements-screen#the-big-screen) on a TV in the hall.

::: details Port 80 is taken
On Windows, IIS or another system service often holds port 80. `docker compose up` then fails with "ports are not
available". Set `LANLOFT_PORT=8080` (or another free port) in `.env` and run `docker compose up -d --wait` again. The
attendees then open `http://<address>:8080`.

Only this one port has to be reachable. The proxy passes `/api` and `/public` to the backend and everything else to the
frontend. The database has no port on the machine at all.
:::
