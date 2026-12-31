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
