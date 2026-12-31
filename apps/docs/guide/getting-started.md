# Getting started

LanLoft runs on one machine in your LAN. The attendees open its address in their browser, e.g. `http://192.168.1.10`.
This page gets it running and gets you logged in.

## What you need

- A machine that stays on all weekend: Windows, macOS or Linux, x86-64 or ARM64 (a Raspberry Pi with a 64-bit system
  works).
- Docker on it: [Docker Desktop](https://www.docker.com/products/docker-desktop/) on Windows and macOS, Docker Engine
  with the compose plugin on Linux.
- Docker Compose 2.23.1 or newer. `docker compose version` shows yours.

## First start

1. Create an empty folder on that machine and open a terminal in it.
2. Run the commands for your system:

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

3. The setup script prints the address to open and the first password of the user `admin`. **Write the password
   down**: it is printed only once.
4. Wait until `docker compose up -d --wait` returns. The first start takes a few minutes, longer on a Raspberry Pi.
5. Open the address in a browser and log in as `admin` with that password. LanLoft then asks you for a new one.

::: details What the setup script does
It downloads `docker-compose.yml` and `.env.example`, and writes a `.env` with fresh secrets and the newest release as
`LANLOFT_VERSION`. It warns when Docker Compose is missing or too old. Running it again keeps everything that is
already set. The first line of the Windows block lets an older PowerShell reach GitHub.

The same script also does the later work: `update [version]` updates LanLoft, `backup` saves the data and
`restore <file>` brings a backup back. See [Update](./update) and [Backup and restore](./backup).

`docker compose up -d --wait` downloads the images and starts four containers: a proxy, the database (MariaDB), the
backend and the frontend. The backend fills the empty database with the defaults: the menu, the permission groups, the
settings and the user `admin`. `docker compose logs -f backend` shows what it does.

Without the script, copy `.env.example` to `.env` and fill in the secrets yourself; the comments in the file explain
each one.
:::

## Switch the language

LanLoft has two languages, German and English, and two things decide which one you see:

- **The buttons and pages** follow the address. `http://<address>/` shows them in German, `http://<address>/en/` in
  English. This guide uses the English names, so open the `/en/` address while you follow it. Every person picks
  their own, so give the `/en/` address to attendees who don't read German.
- **The content** (the rules, the FAQ and the game guides) follows the **Language** setting under **System →
  Settings** (**System → Einstellungen** on the German pages). It counts for everyone and starts with German. Set it to
  English if your party writes its rules in English. See [Settings, menu and language](./settings).

## Next steps

Work through the [checklist before the party](./before-the-party). It links to every page you need.

![The home page](../../e2e/visual/__screenshots__/darwin/pages/home.png)
