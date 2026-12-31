---
paths:
  - "**/*{p,P}laying*"
  - "**/playing/**"
  - "**/eti.ts"
  - "**/eti/**"
---

# ETI player tracking

The `/api/gaming/playing/eti` route (`isPermissionNeeded: false`) is hit by an external LAN-party client that reports hardware-fingerprint fields (mac address, board/BIOS/CPU identifiers, etc.); the backend SHA-1 hashes a fixed subset of those fields (see `generateHash` in `eti.route.ts`) to identify a machine and upserts a "currently playing" row keyed by that hash, with the connection's address (`request.ip`, never a forwarded header). `playingGamesList.route.ts` aggregates the open game sessions (`findOpenWithGameInfo`, joined against `games` by `etiGameId`) into the public "who's playing what" view, each player with their player id. ETI reports only when a game starts and when it is closed, so a row never expires on its own: someone playing one game all day reports once. A machine that crashed or was switched off during a game stays listed until an admin ends it with `deletePlayingMachine` (`DELETE /player/:id`, the close button on the player's chip); `deletePlaying` ends the sessions of every player of a game. As the route is public, a report of a machine not listed yet is refused once 1000 machines are (`MAX_PLAYING_MACHINES` in `services/Playing.ts`): it still answers 200, so the client doesn't retry, and logs a warning; a listed machine keeps reporting.
