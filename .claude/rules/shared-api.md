---
paths:
  - "packages/shared/**"
  - "apps/backend/src/routes/**"
---

# Shared API contracts

`packages/shared/src/api/<domain>/...` holds the TypeBox request/response schemas, mirroring the backend's route domain folders (e.g. `api/gaming/playing/gamesList.schema.ts` backs `routes/gaming/playing/playingGamesList.route.ts`). These are imported directly by both the Fastify route schemas and the frontend, so a change to one side's contract usually means editing the matching file here.

Fastify's AJV coerces request types, so a `Union` of an integer and `Null` turns one into the other: `[Integer, Null]` takes a null as 0, `[Null, Integer]` takes 0, `''` and false as null. A nullable integer where 0 counts (a score, an id) uses `nullableIntegerTypebox` from `api/gaming/tournaments/tournamentFields.schema.ts`, whose JSON type `['integer', 'null']` keeps both.
