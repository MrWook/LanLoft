---
paths:
  - "packages/shared/**"
  - "apps/backend/src/routes/**"
---

# Shared API contracts

`packages/shared/src/api/<domain>/...` holds the TypeBox request/response schemas, mirroring the backend's route domain folders (e.g. `api/gaming/playing/gamesList.schema.ts` backs `routes/gaming/playing/playingGamesList.route.ts`). These are imported directly by both the Fastify route schemas and the frontend, so a change to one side's contract usually means editing the matching file here.

Fastify's AJV coerces request types, so a `Union` of an integer and `Null` turns one into the other: `[Integer, Null]` takes a null as 0, `[Null, Integer]` takes 0, `''` and false as null. A nullable integer where 0 counts (a score, an id) uses `nullableIntegerTypebox` from `api/gaming/tournaments/tournamentFields.schema.ts`, whose JSON type `['integer', 'null']` keeps both.

A write body a route hands on to its repository is closed with `{ additionalProperties: false }`. Fastify's AJV (`removeAdditional: true`) then drops any other key instead of rejecting the request, so no column the form doesn't edit (`isSuper`, `id`) reaches the database. Don't switch AJV to `removeAdditional: 'all'` for that: it would strip the settings edit's keys, whose schema refuses unknown ones with `additionalProperties: Type.Never()`, and the keys of union branches.
