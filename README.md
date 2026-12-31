# LanLoft

A companion web app for LAN parties: timetable, game information, who is playing what (through
ETI), game servers, tournaments, game search, seating plan, chat, polls, orders, downloads and a
livestream, with an admin area for all of it. The [list of features](apps/docs/guide/features.md) names them all.

![The home page of LanLoft](apps/e2e/visual/__screenshots__/darwin/readme/home.png)

[Screenshots of every page](apps/e2e/visual/__screenshots__/darwin/pages) show what it looks like (as the admin, with
example data); they are the baselines of the visual tests, so they stay up to date.

## Run a LAN party

One machine in the LAN runs everything with Docker. In an empty folder on that machine:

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

The [documentation for organizers](apps/docs/guide/getting-started.md) covers the rest: what the machine needs, the
first login, accounts and staff groups, the days before the party, every feature from the check-in to the tournaments,
the shop and the food runs, what to do when something fails, backups, updates and the archive after the party.

## Develop

Needs Node 24 (`.nvmrc`), Yarn 1 and Docker. A Turborepo of the backend (`apps/backend`, Fastify
and Drizzle on MariaDB), the frontend (`apps/frontend`, Nuxt and Vuetify), the end-to-end tests
(`apps/e2e`, Playwright) and the API contracts both apps share (`packages/shared`).

```sh
yarn install                        # also installs the git hooks
cd apps/backend && docker compose up -d && cd ../..   # MariaDB for development
yarn dev                            # backend on :6101, frontend on :6100
```

The backend and its database read `apps/backend/.env` (port, database, credentials; copy it from
`apps/backend/.env.example`, the backend doesn't start without `APP_MYSQL_PASSWORD` and
`APP_JWT_SECRET`). On its first start the backend migrates and seeds the empty database itself and
logs the random password of the seeded `admin` once, unless `APP_ADMIN_INITIAL_PASSWORD` sets it; `yarn migrate:generate` in `apps/backend` is only for a change
of the schema in `src/db/schema`. Swagger UI is at http://localhost:6101/documentation/.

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

### Documentation

The documentation for organizers is a VitePress site in `apps/docs`: `yarn dev` there serves it with hot reload,
`yarn build` builds it into `.vitepress/dist` and fails on a dead link, which the CI checks on every push. Its images are
the baselines of the visual tests, linked by relative path, so they stay up to date.

`.github/workflows/docs.yml` deploys it to GitHub Pages, but only runs by hand for now, since Pages needs a public
repository (or a paid plan). Once the repository is public: set Settings → Pages → Source to "GitHub Actions",
uncomment the `push` trigger in the workflow and point the README's link to `https://mrwook.github.io/LanLoft/`.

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
