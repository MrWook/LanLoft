# LanLoft

A companion web app for LAN parties: timetable, who is playing what (through ETI), game servers, tournaments, chat,
orders, downloads, a livestream and an admin area for all of it. See the [list of features](https://mrwook.github.io/LanLoft/guide/features)
and [screenshots of every page](apps/e2e/visual/__screenshots__/darwin/pages).

![The home page of LanLoft](apps/e2e/visual/__screenshots__/darwin/readme/home.png)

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

Everything else is in the [documentation for organizers](https://mrwook.github.io/LanLoft/guide/getting-started).

## Develop

Needs Node 24, Yarn 1 and Docker. Copy `apps/backend/.env.example` to `apps/backend/.env` and set
`APP_MYSQL_PASSWORD` and `APP_JWT_SECRET`, then:

```sh
yarn install                                          # also installs the git hooks
cd apps/backend && docker compose up -d && cd ../..   # MariaDB
yarn dev                                              # backend on :6101, frontend on :6100
```

On its first start the backend sets up the database and logs the password of the `admin` once. Swagger UI is at
http://localhost:6101/documentation/.

| Command            | What it does                           |
| ------------------ | -------------------------------------- |
| `yarn lint`        | ESLint with `--fix`                    |
| `yarn typecheck`   | TypeScript                             |
| `yarn test`        | unit tests (the backend's need Docker) |
| `yarn test:e2e`    | Playwright against a running setup     |
| `yarn test:visual` | screenshot comparison, macOS only      |
| `yarn build`       | production build                       |

Commit messages follow Conventional Commits. Local-only files go into the ignored `.local/`.

The organizer docs in `apps/docs` are a VitePress site (`yarn dev` there), deployed to GitHub Pages on every push to
`main` that changes them.

### Release

Push a tag `v<version>`; the release workflow builds and pushes the images and creates the GitHub release:

```sh
git tag v1.2.0
git push origin v1.2.0
```

### ETI game images

Upscale with [Upscayl](https://upscayl.org/) (x4, then x2), run `yarn eti:rename-images` in `apps/backend`, then
shrink them with [TinyPNG](https://tinypng.com/).
