# Who is playing (ETI)

The page **Play → Who's playing what** shows which games run in the hall right now and who plays them. It helps
attendees find a game to join. The data comes from ETI, a small program on the attendees' PCs that reports the game
they start.

**Who can do it:** the `admin` sets it up. The `orga` group cleans up the list during the party.

## Set it up

1. Download the ETI client from [eti-lan.xyz](https://www.eti-lan.xyz/) before the party.
2. Offer it on the [downloads page](./downloads).
3. Tell the attendees the address to enter in ETI:

   ```
   http://<address of the machine>/api/gaming/playing/eti
   ```

That's all. A game shows up once the [games list](./games#the-games-list) knows its ETI ID, which it does for most
games.

![Who is playing what](../../e2e/visual/__screenshots__/darwin/pages/playing.png)

## The launcher.ini

The ETI launchers look for `http://launcher.lan/launcher.ini` in the LAN and read the party's settings from it. LanLoft
serves that file, so you change it in LanLoft and not in the lan-server.

1. Point the name `launcher.lan` at the machine that runs LanLoft: a DNS entry on the router, or a line in dnsmasq
   (`address=/launcher.lan/<IP of the machine>`).
2. Open **System → Launcher**. The page lists the entries of the file, with the address the clients read it from, so
   you can check it. Change a value, add an entry of your own with **Add entry**, remove one with the bin, move one with
   the arrows, and click **Save**.

Two entries need your attention:

- `lan_url` is the address the launcher opens for the party. It is `http://launcher.lan`, since LanLoft answers there.
- `stats_url` is where the old ETI client reports the games. It is `http://launcher.lan/api/gaming/playing/eti`, the
  address of the [set-up](#set-it-up) above. Change it only if LanLoft runs under another name.

The nine entries that the page starts with (`lan_title`, `lan_id`, `lan_url`, `force_lan_mode`, `force_http_only`,
`primary_color`, `motd`, `lan_server` and `stats_url`) can't be deleted, only changed. A value can't hold a brace or a
line break.

## During the party

- An attendee clicks **That's me** on their PC, so their name shows instead of the PC's name.
- The `orga` group can **Link to user** a PC whose owner forgot.
- ETI only reports when a game starts and when it closes. A PC that crashed mid-game stays listed: remove it with the
  close button on its chip.

::: details The newer ETI launcher and its lan-server
The newer ETI launcher reports to the ETI lan-server instead of LanLoft. LanLoft can read that server's data when both
run on the same machine:

1. In `docker-compose.yml`, enable the commented line under `volumes` of the backend and point it at the lan-server's
   data folder. Don't make it read-only: the database needs to write its `-shm` file next to it.
2. In the `.env`, set `LAN_SERVER_DB_PATH=/data/lan-server/players.db`.
3. Run `docker compose up -d --wait`.

LanLoft only reads that database and never changes it. Both kinds of client can run at the same time, but they don't
know each other: someone who runs both on one PC counts as two players.
:::
