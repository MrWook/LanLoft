---
paths:
  - "apps/backend/**"
---

# Backend (`apps/backend`)

## Commands

```
yarn dev               # nodemon + esbuild-register, restarts on .ts changes, runs src/startServer.ts
yarn build             # tsc --noEmit: the backend runs from TypeScript through esbuild-register (also in the image), nothing is compiled
yarn test              # vitest run --coverage --watch false
yarn lint / typecheck
yarn migrate:generate  # drizzle-kit generate (schema -> SQL migration)
yarn migrate:apply     # drizzle-kit migrate
yarn db:seed           # runs src/db/seedDbRun.ts
```

`migrate:generate` asks whether a column was renamed when a table drops one column and adds another, and fails without a TTY ("Interactive prompts require a TTY terminal"). From a non-interactive shell, run it in a pseudo-terminal and type the answers with a delay: piped newlines arrive before the first prompt is up, and drizzle-kit then hangs on EOF. `(sleep 10; for i in 1 2 3 4 5 6; do printf '\r'; sleep 3; done) | script -q /dev/null yarn drizzle-kit generate --name <name>` picks the first answer ("create column") at up to six prompts; add rounds for more. Data a migration needs (permissions, menu entries, settings) goes into its `migration.sql` below the generated statements; a migration with data only starts from `yarn drizzle-kit generate --custom --name <name>`.

Local DB setup: `docker compose up -d` in `apps/backend` (the DB-only `apps/backend/docker-compose.yml`, MariaDB on the port and with the credentials of `apps/backend/.env`). The backend migrates and seeds an empty database on its own when it starts (`plugins/drizzle.ts`), so `migrate:generate` is only for a schema change. The seeded super user `admin` gets `APP_ADMIN_INITIAL_PASSWORD` (optional, empty or at least `PASSWORD_MIN_LENGTH`), else a random password logged once as a warning on that start (`seeds/seedUsers.ts`). `APP_MYSQL_PASSWORD` and `APP_JWT_SECRET` have no default in `plugins/env.ts`, so the server refuses to start without them.

Run a single backend test file: `yarn vitest run src/db/repository/Playing.spec.ts` (from `apps/backend`).

## Fastify bootstrap and route conventions

`src/createServer.ts` builds the Fastify instance (pino logging, TypeBox/AJV file-upload support), registers the plugin bundle from `src/fastify/plugins/index.ts` (env, error handling, CORS, helmet, cookies, JWT, websocket, swagger, multipart, static, drizzle, custom-file-creation), then autoloads every `*.route.ts` file under `src/routes` via `@fastify/autoload` (prefixed with `/api`), with sibling `*.hook.ts` files applied as cascading hooks. `src/startServer.ts` calls `createServer()` and listens on `APP_PORT` (3000 by default); it exits when the database isn't reachable, and the container's restart policy tries again. Swagger UI is available at `/documentation/` only with `APP_ENV=local`.

Routes are grouped by domain (`admin/`, `authenticate/`, `files/`, `gaming/{game-information,game-server,playing,timetable,tournaments}`, `general/{announcements,downloads,poll,rules}`, `markup/`). Each route file exports a `FastifyPluginAsyncTypebox` and declares a `schema` (request/response, backed by shared TypeBox schemas) plus `config: { isPermissionNeeded, name }`. That `config` is read by the auth hook in `src/fastify/plugins/authenticate/authentication.ts`: if `isPermissionNeeded` is true it verifies the JWT (issued as an httpOnly cookie), loads the user's status, `permissionGroupId` and `isSuper` from the database (`findSessionUser.ts`, so blocking, deleting or regrouping a user takes effect on their next request) and checks the group against `PermissionsRepository.findRoutePermission(groupId, routeConfigName)`, bypassed only when the user is `isSuper`. A route that needs the user's id reads `request.user`, which that hook sets with the values of the database; a public route whose answer depends on who asks calls `request.jwtVerify()` itself and treats a failure as logged out (see `getUserId` in `routes/general/poll/list.route.ts`). The seed runs only on an empty database (`plugins/drizzle.ts`), so a permission the `user` group gets later also needs an `INSERT` in a migration (see `20261021093721_polls`). So does a new setting, since the settings route only updates existing rows; "empty" means an empty `settings` table, so that migration inserts only into a filled one, or a fresh database never gets seeded (see `20261023075459_livestream_setting`).

Admins manage the groups and their permissions through `routes/admin/permission-groups/`. A permission is the `config.name` of a route with `isPermissionNeeded`: `helper/getGrantablePermissions.ts` lists them from `fastify.routes` (there is no routes table), and several groups may hold the same one (`permissions` is unique on `permissionGroupId` and `name`). Editing a group replaces only its grantable permissions, so the ones seeded for routes that don't exist yet survive. The `user` group (`ATTENDEE_PERMISSION_GROUP_NAME`) can't be renamed or removed, since migrations grant to it by name, and a group with users can't be removed. The admin page (`pages/admin/permissionGroups.vue`) shows a permission by its label `pages.permissionGroups.permissions.<name>`, grouped under the label of its area `pages.permissionGroups.areas.<area>`, the route's prefix without `/api` in camel case (e.g. `gamingTimetable`). `createServer.spec.ts` fails for a new permission route until both labels are in `de.json` and `en.json`. Unless super, a requester hands out only what their own group holds (`helper/requireHeldPermissions.ts`): a group's new permissions, and the group a user is put into or taken out of (`requireHeldGroup`); a permission that gives away full admin rights is listed in `FULL_ADMIN_PERMISSIONS` (`permissionGroupFields.schema.ts`), and the dialog says so next to it.

A route limits its calls with `config.rateLimit` (`@fastify/rate-limit`, registered with `global: false`, answering `tooManyRequests`), like the public feedback route. The login counts only failures instead (`authenticate/helper/FailedLogins.ts`): 10 within 15 minutes lock an IP's tries of a user (by id, as the collation finds a user by several spellings) and of a name (normalized, known or not, so a lock doesn't tell which names exist), counted before the bcrypt compare so tries sent at once can't pass together, and a success clears them, so repeated logins of the e2e runs never hit it.

## Data layer

Drizzle schemas live under `apps/backend/src/db/schema` (grouped into `independent/`, `orders/`, `poll/`, `tournament/`, plus a few top-level tables), migrations are generated into `src/db/migrations` by `drizzle-kit` (config in `apps/backend/drizzle.config.ts`). There is **no shared repository base class**; each `src/db/repository/<Name>.ts` implements its own Drizzle queries directly and is instantiated ad hoc inside route handlers (e.g. `new PlayingRepository(fastify.db)`). Follow that pattern for new repositories.

Uploads live in the folder `APP_UPLOAD_DIR` (default `apps/backend/uploads`, `/data/uploads` with its own volume in the image), outside the source; `@fastify/static` serves it under `/public` next to the assets in `src/public` (the ETI images, `image-not-found.png`), and serves an upload sandboxed, anything but an image as a download (`plugins/uploadHeaders.ts`). Multipart streams every file into the upload folder's `.incoming` while the request is read (`fastify.receiveUpload`, emptied on start and after each request), so a request never holds a file in memory. `fastify.createFile()` (`src/fastify/plugins/createFile.ts`) moves a received file into `files/` and stores `files.filePath` relative to the upload folder (e.g. `/files/foo.png`, also the URL path below `/public`). Turn a stored path into a disk path with `fastify.resolvePublicFile()` and delete with `fastify.removeFile()`; never pass a stored path to `fs` directly. Markup stores a pasted image as `/public/files/<name>` without the API url, which `utils/markdownFactory.ts` puts in front when rendering.

The pool runs one statement per query (`multipleStatements: false`), so a migration separates its statements with `--> statement-breakpoint`. A taken unique value is caught by its index (`isDuplicateEntry(error, '<index>')`) and answered with its own error code, not a 500.

## Testing

Backend tests use two different harnesses, both colocated as `*.spec.ts` next to the file under test (not in a separate test folder):

- **Repository tests** (`src/db/repository/*.spec.ts`) run against a real MariaDB spun up once per test run via Testcontainers (`tests/setup/setupVitest.ts` as Vitest `globalSetup`), with migrations applied automatically. This requires Docker to be running locally.
- **Route tests** (`src/routes/**/*.route.spec.ts`) use `tests/setup/setupFastify.ts` (a bare Fastify instance with just the sensible/custom-error plugins), register a single route, and use `app.inject(...)`. Always build the app with `setupFastify()`: it registers the `HttpError` shared schema that every route's `404: { $ref: 'HttpError' }` resolves against. Repository methods are mocked with `vi.spyOn(SomeRepository.prototype, 'method')` — **mock the repository, not `fastify.db`** — and every repository method the handler reaches needs a mock, since `fastify.db` is an empty stub.

`apps/backend/tests/db/repositories/<Name>Test.ts` holds test subclasses of the repositories (e.g. `SettingsTestRepository extends SettingsRepository`) that add seed/cleanup helpers such as `seedEntry`, `deleteEntry` and `deleteAll`. Repository specs import them via `~/tests/db/repositories/...`; they are helpers, not test suites (their names don't match Vitest's `*.spec.ts`/`*.test.ts` glob).

All repository specs share one database and run in parallel, so a spec that asserts row counts clears its table in `beforeEach` with `repository.deleteAll()` (see `Menu.spec.ts`). The tournament repository specs (`Tournament.spec.ts`, `TournamentTeams.spec.ts`, `TournamentMatches.spec.ts`) are the exception: they share the tournament tables, so a `deleteAll()` in one would delete the rows another is working on; each asserts only on the rows it created and deletes them in `afterEach`. `createServer.spec.ts` boots the full server, which migrates and seeds fixed-id rows on startup; `setupVitest.ts` points it at its own `server_test` database via `APP_MYSQL_DATABASE` so that seeding stays isolated from the repository specs.
