# lan-server image

The ETI lan-server is the server of the newer ETI launcher: the launchers report the games they start to it, and
LanLoft reads its players and sessions from its `players.db`. This folder builds the Docker image
`ghcr.io/mrwook/lanloft-lan-server`, which the `lan-server` service of the root `docker-compose.yml` runs. How to turn
it on at a party is described in the organizers' guide, `apps/docs/guide/eti.md`.

The lan-server is not part of LanLoft and its binaries are not in git. The image is therefore not built by the release
workflow, but by hand with `build.sh`.

## Get the server

Download the Linux release of the lan-server from the ETI website, [eti-lan.xyz](https://www.eti-lan.xyz/): both
`lan-server-linux-amd64.zip` and `lan-server-linux-arm64.zip` of the same release, as the image is built for both
platforms (arm64 for a Raspberry Pi or an Apple silicon Mac at the party).

Each zip holds the server (`lan-server`), its tools (`rclone`, `client-simulator`, `create-test-tournaments`), its
`config.yaml`, the game list `game.db` and `build.txt`, the time of the build.

## Build and push the image

1. Unpack the zips into `vendor/` (ignored by git), from the root of the repository:

   ```sh
   unzip lan-server-linux-amd64.zip -d apps/lan-server/vendor/linux-amd64
   unzip lan-server-linux-arm64.zip -d apps/lan-server/vendor/linux-arm64
   ```

   For a new release, delete the old `vendor/` folders first.

2. Log in to the GitHub container registry with a personal access token that has the `write:packages` scope:

   ```sh
   echo <token> | docker login ghcr.io -u <github user> --password-stdin
   ```

3. Build and push:

   ```sh
   apps/lan-server/build.sh
   ```

   The script refuses zips of two different builds (their `build.txt` differ). It builds `linux/amd64` and
   `linux/arm64` with `docker buildx` and pushes them as `:<build>`, e.g. `:20260918-235353` for the build of
   2026-09-18 23:53:53 UTC, and as `:latest`. The `docker` driver of the default builder builds only one platform
   unless Docker uses the containerd image store, so the script builds with a `docker-container` builder of its own,
   `lanloft-multiarch`, which it creates on the first run. Docker Desktop emulates the other platform out of the box; on
   Linux, buildx needs QEMU for it (`docker run --privileged --rm tonistiigi/binfmt --install all`).

4. On the first push only: the new package on GitHub is private. Make it public in the package's settings, or every
   party machine has to log in to pull it. The script puts the repository into the image index
   (`org.opencontainers.image.source`), so GitHub links the package to LanLoft; a package pushed before that is linked
   by hand with "Connect repository" on its page.

A party runs `:latest` unless its `.env` pins a build with `LAN_SERVER_VERSION=20260918-235353`.

To try the image locally without pushing:

```sh
docker build -t lanloft-lan-server apps/lan-server
docker run --rm -p 8081:80 lanloft-lan-server
```

The server takes a few seconds before it answers on <http://localhost:8081>.

## The image

- Debian slim, as the amd64 binaries need glibc 2.34 or newer (the arm64 ones are static).
- The server runs as uid 1000, the user of the backend image, so the backend can write the `-shm` file of
  `players.db` in the volume they share.
- Its data (`data_dir` of `config.yaml`) is the volume `/app/data`.
- Port 80 is its web address, which the compose setup's proxy serves as `launcher.lan`, and 13339 its chat.
- It runs through `script`, as the server stops its http server without a terminal.
- `config.yaml` comes from the zip, including its admin login `admin` / `lan`. It lives in the volume: the entrypoint
  (`entrypoint.sh`) copies the shipped file to `/app/data/config.yaml` on the first start only and links
  `/app/config.yaml` to it, so a changed admin password or setting survives a new container. A new image never
  overwrites it; to take over the settings of a newer release, delete the file from the volume.
- The server's own update from its UI is undone by the next container, as the binary sits in the image: update by
  pulling the new image.
