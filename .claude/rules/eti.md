---
paths:
  - "**/*{p,P}laying*"
  - "**/playing/**"
  - "**/eti.ts"
  - "**/eti/**"
  - "**/*{l,L}anServer*"
  - "**/*{p,P}layerLink*"
  - "**/*{l,L}auncher*"
  - "**/launcher-settings/**"
---

# ETI player tracking

The playing page ("who is playing what") reads two tables, `etiPlayers` (one row per player and source, with its hardware) and `etiGameSessions` (one row per game a player played: start, end, duration). Playing now means a session without an end. Two sources feed them, and a person who uses both clients is two players.

- **The old ETI launcher** calls `GET /api/gaming/playing/eti` (`isPermissionNeeded: false`) through `services/Playing.ts` when a game starts and when it is closed. The player is the SHA-1 of a fixed subset of the hardware fields (`generateHash` in `eti.route.ts`), source `eti`, with the connection's address (`request.ip`, never a forwarded header). The same game as the open session does nothing, as the client repeats it on every poll; another game ends the open session and opens a new one; no game ends it. It publishes `PLAYING` only when what the page shows changed.
- **The lan-server** (the current launcher's own server) keeps its data in a SQLite file, `players.db`. `helper/LanServerSync.ts` copies it every 5 s when `APP_LAN_SERVER_DB_PATH` is set, and does not start without it. `services/lanServer/readLanServerDb.ts` opens the file read-only and closes it after each tick, so a restarted lan-server is picked up and LanLoft never writes to it. Its schema is private: a missing file, a lock or a missing column is logged once at warn and once at info when it works again, and the next tick retries, so the backend and the ETI route never depend on it. A tick that starts while one runs joins the running sync instead of starting a second one. Its timestamps are Go's `time.String()` output (with a `m=` suffix) or plain `YYYY-MM-DD HH:MM:SS` (`parseLanServerTime.ts`): the Go format carries its own offset, the plain one is read as UTC; an unparseable row is skipped and counted, and the sync keeps its id in memory (`skippedSessionIds`) and reads it again by id with the open sessions, since a later stored session lifts the highest id above it; a restart forgets them. Its game ids are upper case (`CSGO` against `games.etiId` `csgo`), so the sync stores them lower-cased: MariaDB's collation would join them either way, but the frontend compares the ids itself.

ETI reports only when a game starts and ends, so a session never expires: a machine that crashed stays listed until an admin ends it with `deletePlayingMachine` (`DELETE /player/:id`, the close button on the player's chip); `deletePlaying` ends the sessions of every player of a game. Both only end sessions, and the permission names stayed so no grants changed.

Rules the sync keeps, and why:

- **A session ended in LanLoft is never reopened.** The upsert never sets an `endedAt` back to null, as the lan-server still has the session open after an admin closed it.
- **A player has one open session.** The lan-server can leave an old one open (a crashed client never ends it), so the sync ends every open source session that a later session of the same uid follows, at that later session's start. The later session is the next one by start time, ties broken by id (`readLanServerDb.ts`), as the ids need not follow the starts and an end taken from an earlier start would come before the session's own start. It does so before the archive cutoff, so an old open session followed by ended ones is copied as ended instead of showing the player as still playing. The ETI route does the same through its logic.
- **Texts are cut to their column.** The lan-server's fields have no length limit, but strict MariaDB rejects a value longer than its column, which would stop the whole sync. So the sync cuts every text to 191 characters (`ETI_TEXT_LENGTH`, the game id too) and the address to 45 (`ETI_IP_LENGTH`). The ETI route cuts the mainboard it joins from two fields the same way. The uid is the exception: it is the player's key, and a cut one could merge two players, so a player whose uid is longer than 191 characters is skipped with its sessions, with one warning per uid.
- **The archive cutoff** is the newest `parties.createdAt`. The sync skips a session that ended before it, so an archived party doesn't come back, and a player whose `last_seen` is before it unless a kept session references them. The lan-server may not refresh `last_seen` during a game, so a session still open at the archive is copied with its real start along with its player, and whoever plays through it shows again with the next tick.
- **A reset lan-server database** would start its session ids at 1, below the stored highest, so nothing would be copied. The sync warns once (archive, or restart with a cleared database) instead of failing silently. The archive is the reset point.
- **The archive does not overlap a tick.** A tick that read the cutoff before the wipe would copy the wiped players and sessions back, so `archive.route.ts` runs the archive inside `fastify.lanServerSync.pause()`, which waits for a running tick and starts none until the archive settled. `createServer.ts` decorates `lanServerSync` before the routes, null without `APP_LAN_SERVER_DB_PATH` (and in the tests), and the archive then runs on its own.
- **`MAX_PLAYING_MACHINES` (1000) counts only `eti` players.** The cap guards the public route against spam; the lan-server is a source the admin configured, so its roster must not lock ETI machines out, and the sync has no cap. A listed machine keeps reporting, a new one beyond the cap answers 200 (so the client doesn't retry) and logs a warning.
- **`PLAYING` is published only when the open sessions the page shows change** (player id, name or game), so neither the polling nor the sync's ticks flood the clients.

`playingGamesList.route.ts` groups the open sessions into one card per game known to `games`, sorted by player count and then by name, each player identified by its `id`. The tables are party data and `wipeParty.ts` empties them.

## Links to users

Nothing the clients send tells LanLoft which user a player is, and neither the IP (players of an online server share one location) nor the name (in-game names differ from nicknames) is reliable, so a player is never matched automatically: a person links it. `etiPlayerLinks` (`source`, `sourceKey`, `userId`) is keyed like the player but is not party data, so `wipeParty.ts` leaves it alone and the same PC is linked again at the next party as soon as it reports. A user can hold several links.

- The user claims a player with `playingClaim` (group `user`), "That's me" on an unlinked chip and "That's not me" on their own. Claiming a player an active user holds answers 409 `playerAlreadyLinked`; a link held by a user who is not active (blocked, deleted, only registered) is taken over, as nobody can use it anymore. `EtiPlayerLinksRepository.claim` decides in one read-committed transaction that locks the link row `FOR UPDATE` first, so a link deleted meanwhile counts as free and of two claims at once the second sees the first one's link. It locks only the link row and reads the holder's status unlocked, since the deletion of a user locks the user before its links.
- An admin sets or clears any link with `playingLinkEdit` (`orga`, `admin`). The games list carries `isLinked` next to `userId`, so the clear item shows for a link whose user is not active too, although `userId` is null there; the picker lists the active users through `GET /gaming/playing/link-candidates`, which shares that permission.
- A linked chip shows the user's display name (the nickname, else the username); a user who is not active falls back to the in-game name. The attendee list joins the open sessions through the links.
- Every link change publishes `PLAYING`, since the page's names change.

## Launcher settings

The LAN launcher reads its `launcher.ini` from the LAN address. The lines are the rows of `launcherSettings` (`key`, `value`, `position`; the table belongs to the installation, so `wipeParty` keeps it). `GET /api/launcher.ini` (`routes/launcherIni.route.ts`) is public, answers `text/plain` with `no-store` and writes one `key { value }` per line in the order of `position`; Caddy serves it as `/launcher.ini` (see `deployment.md`). The base keys in `LAUNCHER_BASE_SETTINGS` (`packages/shared`) are seeded by the migration and `seedDb` and can't be deleted. The admin page (`pages/admin/launcher.vue`, menu entry `launcherSettingsList`) edits the whole list: `PUT /admin/launcher-settings` (`launcherSettingsEdit`) replaces it and answers the saved list, and refuses a repeated key with 400 `launcherSettingDuplicateKey` and a list without a base key with 400 `launcherSettingBaseKeyMissing`. Keys and values follow `LAUNCHER_KEY_PATTERN` and `LAUNCHER_VALUE_PATTERN` (no braces in a value), in the schema and in the page's rules; an empty value is allowed.
