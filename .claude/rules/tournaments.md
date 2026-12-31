---
paths:
  - "**/*{t,T}ournament*"
  - "**/*tournament*/**"
  - "/CONTEXT.md"
  - "apps/backend/tests/visual/seedExampleData.ts"
---

# Tournaments

The domain terms (seed, bye, placement bracket, standings …) are defined in `CONTEXT.md`.

- The engine in `apps/backend/src/services/tournament/` is pure functions with colocated specs, so the logic with the most edge cases (byes, losers bracket, placement brackets) is tested without a database; `simulation.spec.ts` plays every mode to the end with 2 to 17 teams. Standings are computed on every read and never stored, so no points column can drift. The engine refuses a change by throwing a `TournamentError` with an `ErrorCodes` value, which a route rethrows as that custom error (`helper/rethrowTournamentError.ts`). A mode's settings are resolved and validated in `packages/shared/src/api/gaming/tournaments/tournamentSettings.ts`; its spec sits in the engine folder, since `packages/shared` has no test runner.
- `TournamentMatchesRepository.applyChange(tournamentId, change, now)` is the only writer of matches, apart from `setGameServer`, which only links a game server. In one read-committed transaction it locks the tournament row, loads the `TournamentState`, runs `change` on a copy and stores the difference; a throw, a `TournamentError` included, rolls it all back. The routes that start, reset or play a tournament pass it a state change of `stateChanges.ts`; the lock is what keeps two confirmations at once from moving a team on twice. Team changes lock the same row (`withLockedTournament` in `TournamentTeams.ts`), so sign-ups at the same moment can't exceed `maxTeams` or the team size.
- Permissions: the attendee routes (signing up is `tournamentJoin`, reporting a result `tournamentUpdateWinner`, plus the team, leave, check-in, confirm and dispute routes) are granted to the `user` group in `seeds/seedPermissions.ts` and, for existing databases, by `INSERT IGNORE` in the `20261021143426_tournaments` migration; the admin routes are held by the predefined `tournaments` group (`predefinedPermissionGroups.ts`). In the frontend, `composables/pages/gaming/useTournaments.ts` has an `isAllowedTo…` per route, and each button follows the permission of the route it calls.
- The permission only says the group may call the route, so every attendee route acts for the requesting user (`request.user`) and checks their part itself: the match state changes look for the user's team among the match's teams (`tournamentNotParticipant`, `tournamentOwnReport`), the team routes act on the user's own membership (`TournamentTeamsRepository.findMembership`) or require the captain (`helper/requireTeamCaptain.ts`).
- Every route under `routes/gaming/tournaments/` that changes data declares `LiveUpdateTopic.TOURNAMENTS`; the list, the details page and the home page's `TournamentsSection.vue` refresh on it.
- Specs: `apps/backend/tests/tournament/` builds and plays engine tournaments (`engine.ts`), injects a route as a given user (`injectAs` in `routeHarness.ts`) and, for the match routes, runs the real state change on a prepared state in place of `applyChange` (`runChangeOn` in `matchState.ts`).
- Visual seed: `apps/backend/tests/visual/seedExampleData.ts` inserts tournaments 1–7 in `registration` with fixed ids, names, dates and teams (ids 101…, 201…, …), then starts and plays 1–5 and 7 through `applyChange` and the real engine; 6 still takes sign-ups. `startTournament(state, () => 0)` with seeded teams and one fixed `now` per tournament give the same draw and match times on every run. Match ids come from the database, so the seed finds a match by its teams. To change what a page shows, play its tournament further through `playTournament` there.
