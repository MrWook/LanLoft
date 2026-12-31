---
paths:
  - "/docker-compose.yml"
  - "/.env.example"
  - "/.dockerignore"
  - "/README.md"
  - "**/Dockerfile"
  - ".github/workflows/**"
---

# Deployment

Root `docker-compose.yml` is the setup of a party (the root `README.md` describes running, backing up and updating it): MariaDB, the backend and the frontend from `ghcr.io/mrwook/lanloft-{backend,frontend}:${LANLOFT_VERSION}`. It reads the secrets and the public urls from the `.env` next to it (template `.env.example`) and refuses to start without the secrets; the optional `ADMIN_INITIAL_PASSWORD` goes to the backend as `APP_ADMIN_INITIAL_PASSWORD` (empty means a random one in the log). The backend waits for MariaDB's healthcheck, every service restarts unless stopped, MariaDB is published on `127.0.0.1` only, and the uploads sit in the volume `backend_uploads`. `.dockerignore` is an allowlist, so a new folder the image needs has to be named there; `.env` files, dumps, `.local/` and uploads never get into the image. Images are built per-app from `apps/backend/Dockerfile` / `apps/frontend/Dockerfile` (the frontend's copies `apps/frontend/.output`, so `nuxt build` runs first); pushing a tag `v<version>` runs the CI and then `.github/workflows/release.yml`, which pushes both as `:<version>`, `:<commit>` and `:latest`.
