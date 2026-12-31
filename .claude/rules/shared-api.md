---
paths:
  - "packages/shared/**"
  - "apps/backend/src/routes/**"
---

# Shared API contracts

`packages/shared/src/api/<domain>/...` holds the TypeBox request/response schemas, mirroring the backend's route domain folders (e.g. `api/gaming/playing/gamesList.schema.ts` backs `routes/gaming/playing/playingGamesList.route.ts`). These are imported directly by both the Fastify route schemas and the frontend, so a change to one side's contract usually means editing the matching file here.

Fastify's AJV coerces request types, so a `Union` of an integer and `Null` turns one into the other: `[Integer, Null]` takes a null as 0, `[Null, Integer]` takes 0, `''` and false as null. A nullable integer where 0 counts (a score, an id) uses `nullableIntegerTypebox` from `api/gaming/tournaments/tournamentFields.schema.ts`, whose JSON type `['integer', 'null']` keeps both.

A write body a route hands on to its repository is closed with `{ additionalProperties: false }`. Fastify's AJV (`removeAdditional: true`) then drops any other key instead of rejecting the request, so no column the form doesn't edit (`isSuper`, `id`) reaches the database. Don't switch AJV to `removeAdditional: 'all'` for that: it would strip the settings edit's keys, whose schema refuses unknown ones with `additionalProperties: Type.Never()`, and the keys of union branches.

The formats `date-time` and `date` are not the ones of ajv-formats: `src/fastify/storableDateFormats.ts` of the backend replaces them in Fastify's `ajv.onCreate` (in `createServer.ts` and `tests/setup/setupFastify.ts`; in `plugins` they would be overwritten, as Fastify adds ajv-formats after them). They take only what `new Date` reads to a valid instant and a DATETIME column stores: no leap second (`23:59:60`), no offset without minutes (`+01`), an offset is required, and the year in UTC lies within 1000-9999. So a route turns a body's date-time into a `Date` without a NaN check of its own, and a value outside answers a 400 instead of a 500 from `new Date` or MariaDB. The frontend sends `toISOString()` and is not affected.
