# LanLoft

A companion web app for LAN parties: timetable, game information, who is playing what (through
ETI), game servers, tournaments, game search, seating plan, polls, orders, downloads and a
livestream, with an admin area for all of it.

![The home page of LanLoft](apps/e2e/visual/__screenshots__/darwin/readme/home.png)

[Screenshots of every page](apps/e2e/visual/__screenshots__/darwin/pages) show what it looks like (as the admin, with
example data); they are the baselines of the visual tests, so they stay up to date.

// TODO this readme file is quite big maybe we should add a static site documentation in github pages 

## Run a LAN party

One machine in the LAN runs everything with Docker ([Docker Desktop](https://www.docker.com/products/docker-desktop/)
on Windows and macOS, Docker Engine with the compose plugin on Linux, x86-64 or ARM64 like a Raspberry Pi with a 64-bit
system). It needs Docker Compose 2.23.1 or newer, which `docker compose version` shows; an older one rejects the
`docker-compose.yml`. The attendees open one address, `http://<address of that machine>`, in their browser.
The big screen for the hall is at `/screen` (Admin → Settings links it). Over plain `http` the browser cannot keep that
display awake, so turn off its sleep in the operating system or the kiosk browser; `https` or `localhost` keeps it awake.

### First start

In an empty folder on that machine:

```sh
# Linux, macOS
curl -fsSLO https://raw.githubusercontent.com/MrWook/LanLoft/main/setup.sh
sh setup.sh
docker compose up -d --wait
```

```powershell
# Windows (PowerShell)
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest -UseBasicParsing https://raw.githubusercontent.com/MrWook/LanLoft/main/setup.ps1 -OutFile setup.ps1
powershell -ExecutionPolicy Bypass -File setup.ps1
docker compose up -d --wait
```

The setup script downloads `docker-compose.yml` and `.env.example`, writes a `.env` with fresh secrets and the newest
release as `LANLOFT_VERSION`, warns when Docker Compose is missing or too old, and prints the address to open and the
first password of `admin` (the first line of the Windows block lets an older PowerShell reach GitHub). Running it again
keeps what is set and no longer prints the password, which only holds until the first login.
`docker compose up -d --wait` pulls the images; MariaDB creates the database on its first start, and the backend waits
for it, migrates it and fills it with the defaults (menu, permissions, settings, an admin). The command returns once the
page works, which takes a few minutes on the first start, longer on a Raspberry Pi. Log in as `admin` with that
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
  none. `LANLOFT_VERSION` in `.env` names the release, so the images you tested at home are the ones that run at the
  party; with `latest` a pull on site may bring a newer one.

### When something fails

- **"ports are not available"** on `docker compose up`: another program holds the port, see above.
- **"Pool overlaps with other one on this address space"**: the network of LanLoft (`172.31.250.0/24` in
  `docker-compose.yml`) collides with a network of the machine, e.g. a VPN. Replace `172.31.250` with a free range like
  `172.30.250` in the three places of `docker-compose.yml` (the subnet, the proxy's `ipv4_address` and
  `APP_TRUST_PROXY`).
- **`docker compose up -d --wait` ends with an unhealthy container**: `docker compose logs backend` (or `mysql`,
  `frontend`) names the reason.

### Downloads

A download on the downloads page is either an uploaded file or a link, never both. An upload may have up to 8 GiB;
LanLoft computes its size and SHA-256 checksum, and the proxy of `docker-compose.yml` passes a file of any size to the
backend. A link (`http(s)://`, `ftp://`, `smb://`, `steam://` or a network path like `\\server\share`, at most 2048
characters) suits a game that sits on a share of the LAN or is installed through Steam; its size and checksum are
optional and typed by hand. The browser opens `http(s)://` and `steam://` links, the others are offered for copying.

### Who is playing what (ETI)

The "who is playing what" page fills from ETI, a client on the attendees' PCs that reports the running game. Download
it from https://www.eti-lan.xyz/ before the party and share it, e.g. on the downloads page. Point it at `http://<address of the machine>/api/gaming/playing/eti`. A reported game shows up once a game in Admin →
Games carries its ETI ID. ETI reports only when a game starts and closes, so a PC that crashed mid-game stays listed
until an admin removes it with the close button on its chip.

The newer ETI launcher reports to the ETI lan-server instead. LanLoft reads that server's `players.db` when both run on
one machine: mount the lan-server's data folder into the backend in `docker-compose.yml` (the commented line under
`volumes`, writable, as the database needs its `-shm` file) and set `LAN_SERVER_DB_PATH=/data/lan-server/players.db` in
the `.env`. Both clients can run at the same time, but they know nothing of each other: a person who runs both on one PC
counts as two players. Without the variable the sync stays off.

### Game servers of an online LanLoft

A LanLoft in the LAN queries the game servers itself. A LanLoft hosted online cannot reach them, so a small agent on
any machine of the LAN with Node 24 queries them and reports to it. Generate the agent token under Admin → Settings,
download `lanloft-poll-agent.mjs` from the [release](https://github.com/MrWook/LanLoft/releases) of your version and
start it:

```sh
node lanloft-poll-agent.mjs --url https://<address of the LanLoft> --token <agent token>
```

`LANLOFT_URL` and `LANLOFT_AGENT_TOKEN` work instead of the flags. The agent queries the servers every 30 seconds and
logs how many answer; while it reports nothing, the game servers page shows them as unknown. Clearing the token in the
settings refuses the agent (it logs the refused token and keeps trying) and lets the LanLoft query the servers itself
again.

### Backup and restore

The database is in the volume `mariadbdata`, the uploads (downloads, images of the catalog and the
pages) in `backend_uploads`. Back up both before an update, into `lanloft.sql` and a folder `uploads` that doesn't
exist yet. The commands copy the files with `docker compose cp` instead of redirecting the output, so they work the
same in PowerShell, where `>` would change the bytes and `<` doesn't exist:

```sh
docker compose exec mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mariadb-dump -uroot lanloft > /tmp/lanloft.sql'
docker compose cp mysql:/tmp/lanloft.sql lanloft.sql
docker compose exec mysql rm /tmp/lanloft.sql
docker compose cp backend:/data/uploads uploads
```

Restore into a running setup:

```sh
docker compose cp lanloft.sql mysql:/tmp/lanloft.sql
docker compose exec mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mariadb -uroot lanloft < /tmp/lanloft.sql && rm /tmp/lanloft.sql'
docker compose cp uploads/. backend:/data/uploads
docker compose exec -u root backend chown -R node:node /data/uploads
```

The last line hands the copied files back to the backend, which runs as `node`.

The export under Admin → Settings gives the same database dump through the browser. A dump holds
every password hash, so keep it off shared drives.

### Update

Set `LANLOFT_VERSION` in `.env` to the new release (see the
[releases](https://github.com/MrWook/LanLoft/releases); `latest` follows the newest one on every pull), then:

```sh
docker compose pull
docker compose up -d --wait
```

The volumes stay, so the database and the uploads survive an update; the backend migrates the database when it starts.
To go back, set `LANLOFT_VERSION` to the release before and restore the backup taken before the update, since a
migration isn't undone by an older image.

### After the party

The recap page (`/general/recap`, menu "Rückblick") shows the running party as the archive would store it, and below
it the Hall of Fame of the archived parties, each with its own page. The money of a recap (revenue, open payments, the
balances) shows only to a group with the permission of the orders report.

Archive the party on the settings page (`/admin/settings`, "Party archivieren"), which takes the permission
`partiesArchive`: the super admin has it, a group only once an admin grants it. The dialog first downloads a database dump, then stores the recap and empties
the party:

- It asks for the name, the start and the end of the next party (a party of one day starts and ends on the same day),
  which replace the settings.
- Open money, i.e. an outstanding balance or an unpaid order, needs a confirmation, since the wipe deletes it; settle
  it at the counter first. The dialog follows the orders while it is open.
- It lists the things of the board that are still lent out, which the wipe deletes too, so hand them back first.
- The wipe deletes the tournaments, the orders and the balance transactions, the polls, the announcements, the game
  searches, the seats taken, the ETI playing data, the timetable, the feedback, the board, the duty rota and the
  history of the game servers, and it clears every user's paid and checked-in state. It keeps the users and groups,
  the games, the seating plans, the sponsors, the shop's catalog, the cards and the settings. The recap lists the
  sponsors by name and link.
- A second archive within a minute is refused, so a double click never archives an empty party.

```sh
docker compose stop    # stops LanLoft, `docker compose up -d --wait` starts it again
docker compose down    # also removes the containers; the database and the uploads stay in their volumes
```

`docker compose down -v` deletes the volumes as well, i.e. the database and every upload, so back up first.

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
`:latest` (`.github/workflows/release.yml`), once the checks of the CI passed, and then creates the GitHub release with
generated notes. The setup scripts write the newest release into a fresh `.env`, so it only appears once both images
exist. A pre-release tag (`v1.3.0-rc.1`) becomes a GitHub pre-release, and it and a tag below the highest version (a
`v1.1.5` after `v1.2.0`) move neither `:latest` nor the latest release:

```sh
git tag v1.2.0
git push origin v1.2.0
```

### ETI game images

- upscale the images with https://upscayl.org/, x4 and then x2 again;
- `yarn eti:rename-images` in `apps/backend` gives the upscaled files in
  `src/public/images/eti/etiAssetsOutput` the names of the originals in `etiAssetsInput`;
- shrink them with https://tinypng.com/ (20 images per IP).
