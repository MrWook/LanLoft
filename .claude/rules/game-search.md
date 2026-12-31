---
paths:
  - "**/*{g,G}ameSearch*"
  - "**/{gameSearch,game-search}/**"
---

# Game search

- An attendee posts a search for a game of the games list (`GET /gaming/game-search/games`; `gameSearch.gameName` references `games.name`, so the games merge moves searches onto the merged game), and others join until `maxPlayers`. The creator starts, reopens, cancels or finishes it (`isGameSearchStatusChangeAllowed` in `packages/shared/src/api/gaming/gameSearch/gameSearchTypes.ts`). `GameSearchCloser` (`src/helper/`, started in `createServer.ts`) sets a search to done once it sat open for `GAME_SEARCH_OPEN_HOURS` or running for `GAME_SEARCH_RUNNING_HOURS` since `statusChangedAt`; a done search is no longer listed.
- `GameSearchRepository` locks the search's row for a join, leave or status change (`withLockedSearch`) and the user's row for a post, so joins at once can't overfill a search and a user can't hold two open or running ones. `closeStale` selects the stale ids without a lock and updates by id, checking the staleness again: that locks rows in the order a status change does, where an update through the status index would deadlock with one. Each search gets its own update, and only those whose update changed a row come back, so the members of a search reopened in between are not told it closed.
- Permissions: `gameSearchCreate`, `gameSearchJoin` (join and leave) and `gameSearchUpdateStatus` go to the `user` group, `gameSearchRemove` (deleting anyone's search) to no group. As with tournaments, the attendee routes act for `request.user`, and `utils/gameSearchActions.ts` in the frontend shows a button only for the viewer's part in the search (player, creator). The repository refuses with a `GameSearchError`, which a route rethrows through `rethrowGameSearchError`.
- The routes, the closer, the games merge and the user deletion publish `LiveUpdateTopic.GAME_SEARCH`; the page `pages/gaming/gameSearch.vue` and the home page's `GameSearchSection.vue` refresh on it.
