# LanLoft

A companion web app for LAN parties: timetable, game information, who is playing what (through
ETI), game servers, tournaments, game search, seating plan, polls, orders, downloads and a
livestream, with an admin area for all of it.

## Run a LAN party

One machine in the LAN runs everything with Docker ([Docker Desktop](https://www.docker.com/products/docker-desktop/)
on Windows and macOS, Docker Engine with the compose plugin on Linux, x86-64 or ARM64 like a Raspberry Pi with a 64-bit
system). It needs Docker Compose 2.23.1 or newer, which `docker compose version` shows; an older one rejects the
`docker-compose.yml`. The attendees open one address, `http://<address of that machine>`, in their browser.

### First start

In an empty folder on that machine:

```sh
# Linux, macOS
curl -fsSLO https://raw.githubusercontent.com/MrWook/LanLoft/main/setup.sh
sh setup.sh
docker compose up -d
```

```powershell
# Windows (PowerShell)
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest -UseBasicParsing https://raw.githubusercontent.com/MrWook/LanLoft/main/setup.ps1 -OutFile setup.ps1
powershell -ExecutionPolicy Bypass -File setup.ps1
docker compose up -d
```

The setup script downloads `docker-compose.yml` and `.env.example`, writes a `.env` with fresh secrets and prints the
address to open and the first password of `admin` (the first line of the Windows block lets an older PowerShell reach
GitHub). Running it again keeps what is set and no longer prints the password, which only holds until the first login.
`docker compose up -d` pulls the images; MariaDB creates the database on its first start, and the backend waits for it,
migrates it and fills it with the defaults (menu, permissions, settings, an admin). Log in as `admin` with that
password; the first login asks for a new one. `docker compose logs -f backend` shows what the backend does.

Without the script, copy `.env.example` to `.env` and fill in the secrets yourself, see the comments in it.

### Before the party

- **Give the machine a fixed address** in the LAN (a static IP or a DHCP reservation in the router), since the
  attendees and their ETI clients use that address all weekend.
- **Open the port** in the machine's firewall: 80, or `LANLOFT_PORT` in `.env` when 80 is taken, e.g. `8080`; the
  attendees then open `http://<address>:8080`. On Windows, IIS or another service of the system often holds 80, so
  `docker compose up` fails with "ports are not available"; allow Docker Desktop through the Windows Defender Firewall
  for private networks. Nothing else has to be reachable: the proxy in front passes `/api` and `/public` to the backend
  and the rest to the frontend, and MariaDB has no port on the machine at all.
- **Set up the party** after the first login: under Admin → Settings its name, dates, language and time zone (German
  and `Europe/Berlin` until changed), and the rules on the rules page, which start out in German.
- **Pull the images at home** with `docker compose pull`, in case the party has no internet. Once pulled, LanLoft needs
  none.

### Who is playing what (ETI)

The "who is playing what" page fills from ETI, a client on the attendees' PCs that reports the running game. Download
it from https://www.eti-lan.xyz/ before the party and share it, e.g. on the downloads page. Point it at `http://<address of the machine>/api/gaming/playing/eti`. A reported game shows up once a game in Admin →
Games carries its ETI ID. ETI reports only when a game starts and closes, so a PC that crashed mid-game stays listed
until an admin removes it with the close button on its chip.

### Backup and restore

The database is in the volume `mariadbdata`, the uploads (downloads, images of the catalog and the
pages) in `backend_uploads`. Back up both before an update:

```sh
docker compose exec mysql sh -c 'mariadb-dump -uroot -p"$MYSQL_ROOT_PASSWORD" lanloft' > lanloft.sql
docker compose exec backend tar czf - -C /data/uploads . > uploads.tgz
```

Restore into a running setup:

```sh
docker compose exec -T mysql sh -c 'mariadb -uroot -p"$MYSQL_ROOT_PASSWORD" lanloft' < lanloft.sql
docker compose exec -T backend tar xzf - -C /data/uploads < uploads.tgz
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

### Releasing a version

Pushing a tag `v<version>` builds both images and pushes them as `:<version>`, `:<commit>` and
`:latest` (`.github/workflows/release.yml`), once the checks of the CI passed:

```sh
git tag v1.2.0
git push origin v1.2.0
```

### ETI game images

- upscale the images with https://upscayl.org/, x4 and then x2 again;
- `yarn eti:rename-images` in `apps/backend` gives the upscaled files in
  `src/public/images/eti/etiAssetsOutput` the names of the originals in `etiAssetsInput`;
- shrink them with https://tinypng.com/ (20 images per IP).
