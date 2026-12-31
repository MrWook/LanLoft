# LanLoft

A companion web app for LAN parties: timetable, game information, who is playing what (through
ETI), game servers, tournaments, game search, seating plan, polls, orders, downloads and a
livestream, with an admin area for all of it.

## Run a LAN party

One machine in the LAN runs MariaDB, the backend and the frontend with Docker Compose. Everything
it needs is `docker-compose.yml` and a `.env` next to it.

### First start

1. Copy `docker-compose.yml` and `.env.example` to the machine and rename `.env.example` to
   `.env`.
2. Fill in `.env`: the three secrets (each one from `openssl rand -base64 32`), optionally the
   first password of `admin` (`ADMIN_INITIAL_PASSWORD`), and the urls under
   which the attendees reach the machine, e.g. `http://192.168.1.10:2999` and
   `http://192.168.1.10:3000`.
3. `docker compose up -d`. It pulls the images from `ghcr.io/mrwook/lanloft-*`; MariaDB creates
   the database on its first start, and the backend waits for it, migrates it and fills the empty
   database with the defaults (menu, permissions, settings, an admin).
4. Log in as `admin` with `ADMIN_INITIAL_PASSWORD`. Left empty, the seed gives that super user a
   random password and prints it once to the log of that first start
   (`docker compose logs backend | grep "super user"`). Either way, set a new one right away under
   Admin → Users.

`docker compose logs -f backend` shows what the backend does.

### What the attendees' PCs have to reach

- the frontend, port 2999 (`LANLOFT_FRONTEND_URL`);
- the API, port 3000 (`LANLOFT_API_URL`): the browser calls it directly, not through the frontend,
  and the ETI client reports the running games to `/api/gaming/playing/eti` there.

MariaDB is published on `127.0.0.1` only, the backend reaches it through the compose network.

### Backup and restore

The database is in the volume `mariadbdata`, the uploads (downloads, images of the catalog and the
pages) in `backend_uploads`. Back up both before an update:

```sh
docker compose exec mysql sh -c 'mariadb-dump -uroot -p"$MYSQL_ROOT_PASSWORD" lanloft' > lanloft.sql
docker run --rm -v lan-loft2_backend_uploads:/data -v "$PWD":/backup alpine tar czf /backup/uploads.tgz -C /data .
```

Restore into a running setup:

```sh
docker compose exec -T mysql sh -c 'mariadb -uroot -p"$MYSQL_ROOT_PASSWORD" lanloft' < lanloft.sql
docker run --rm -v lan-loft2_backend_uploads:/data -v "$PWD":/backup alpine tar xzf /backup/uploads.tgz -C /data
```

The export under Admin → Settings gives the same database dump through the browser. A dump holds
every password hash, so keep it off shared drives.

### Update

```sh
docker compose pull
docker compose up -d
```

`LANLOFT_VERSION` in `.env` picks the release (`latest` by default). The volumes stay, so the
database and the uploads survive an update; the backend migrates the database when it starts. To
go back, set `LANLOFT_VERSION` to the release before and restore the backup taken before the
update, since a migration isn't undone by an older image.

### Releasing a version

Pushing a tag `v<version>` builds both images and pushes them as `:<version>`, `:<commit>` and
`:latest` (`.github/workflows/release.yml`), once the checks of the CI passed:

```sh
git tag v1.2.0
git push origin v1.2.0
```

## Develop

Needs Node 24 (`.nvmrc`), Yarn 1 and Docker. A Turborepo of the backend (`apps/backend`, Fastify
and Drizzle on MariaDB), the frontend (`apps/frontend`, Nuxt and Vuetify), the end-to-end tests
(`apps/e2e`, Playwright) and the API contracts both apps share (`packages/shared`).

```sh
yarn install                        # also installs the git hooks
cd apps/backend && docker compose up -d && cd ../..   # MariaDB for development
yarn dev                            # backend on :3000, frontend on :2999
```

The backend and its database read `apps/backend/.env` (port, database, credentials; copy it from
`apps/backend/.env.example`, the backend doesn't start without `APP_MYSQL_PASSWORD` and
`APP_JWT_SECRET`). On its first start the backend migrates and seeds the empty database itself and
logs the random password of the seeded `admin` once, unless `APP_ADMIN_INITIAL_PASSWORD` sets it; `yarn migrate:generate` in `apps/backend` is only for a change
of the schema in `src/db/schema`. Swagger UI is at http://localhost:3000/documentation/.

| Command            | What it does                                                                          |
| ------------------ | ------------------------------------------------------------------------------------- |
| `yarn lint`        | ESLint with `--fix` in every workspace                                                |
| `yarn lint:check`  | ESLint without fixing, as the CI runs it                                              |
| `yarn typecheck`   | TypeScript in every workspace                                                         |
| `yarn test`        | the unit tests; the backend's need Docker (Testcontainers)                            |
| `yarn test:e2e`    | Playwright against a running setup, see `apps/e2e/.env.example`                       |
| `yarn test:visual` | screenshot comparison, starts its own backend and frontend                            |
| `yarn build`       | the frontend's production build; the backend runs from TypeScript and only typechecks |

The git hooks check the commit message (Conventional Commits, `commitlint.config.cjs`) and run
`eslint --fix` on the staged files. The CI (`.github/workflows/ci.yml`) runs `lint:check`,
`typecheck` and `test` on every push and fails on a critical advisory of a production dependency.
The visual baselines are macOS screenshots, so `test:visual` runs locally only.

Files that belong to this machine only (notes, database dumps, the files of a party) go into
`.local/`, which git, Docker, ESLint and Prettier ignore.

### ETI game images

- upscale the images with https://upscayl.org/, x4 and then x2 again;
- `yarn eti:rename-images` in `apps/backend` gives the upscaled files in
  `src/public/images/eti/etiAssetsOutput` the names of the originals in `etiAssetsInput`;
- shrink them with https://tinypng.com/ (20 images per IP).
