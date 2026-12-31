# LanLoft backend

Fastify and Drizzle on MariaDB. How to run it is in the root `README.md`.

## Database for development

`docker compose up -d` in this folder starts MariaDB on the port and with the database and
credentials of `apps/backend/.env` (copy it from `.env.example`). On its first start
the backend migrates the empty database and seeds it. The seeded super user `admin` gets
`APP_ADMIN_INITIAL_PASSWORD`, or else a random password the backend logs once, so a fresh clone
needs no further step.

- `bun run migrate:generate` writes a migration for a change of the schema in `src/db/schema`;
- `bun run migrate:apply` applies the migrations without starting the server;
- `bun run db:seed` seeds a database by hand.

## Swagger

http://localhost:6101/documentation/, only with `APP_ENV=local`.

## A new menu entry

- add it to `src/db/seeds/seedMenu.ts` and, for the databases that are seeded already, insert it
  in a migration;
- add its route and icon to `apps/frontend/app/utils/getMenu.ts`.
