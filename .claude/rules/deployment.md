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

Root `docker-compose.yml` is the setup of a party (the root `README.md` describes running, backing up and updating it): a Caddy proxy, MariaDB, the backend and the frontend from `ghcr.io/mrwook/lanloft-{backend,frontend}:${LANLOFT_VERSION}`. Only the proxy is published (`${LANLOFT_PORT:-80}`); its Caddyfile is inlined under `configs` and sends `/api/*` and `/public/*` (the websocket included) to the backend and everything else to the frontend, so the browsers and the ETI clients use one origin. The frontend therefore gets an empty `LAN_LOFT_PUBLIC_API_URL` (relative urls), the PWA's `navigateFallbackDenylist` keeps `/api`, `/public` and `/documentation` out of the cached app, and the backend's `APP_FRONTEND` (CORS, JWT audience, secure cookie) is the optional `LANLOFT_URL`, `http://localhost` without it. The network has a fixed subnet and the proxy the fixed address `172.31.250.10`, which the backend gets as `APP_TRUST_PROXY` (comma separated, `helper/trustProxy.ts`; unset trusts none): `request.ip`, which the login attempts and the ETI reports go by, comes from the proxy's `X-Forwarded-For` only. The project name `lan-loft` stays, so existing volumes survive. It reads the secrets from the `.env` next to it (template `.env.example`, filled by the root `setup.sh` / `setup.ps1`, which also download the compose file and the template when missing and only fill keys that are still empty) and refuses to start without the secrets; the optional `ADMIN_INITIAL_PASSWORD` goes to the backend as `APP_ADMIN_INITIAL_PASSWORD` (empty means a random one in the log). The backend waits for MariaDB's healthcheck, every service restarts unless stopped, MariaDB is published on `127.0.0.1` only, and the uploads sit in the volume `backend_uploads` (the README backs it up through `docker compose exec backend tar`, so no volume name is hard-coded). `.dockerignore` is an allowlist, so a new folder the image needs has to be named there; `.env` files, dumps, `.local/` and uploads never get into the image. Images are built per-app from `apps/backend/Dockerfile` / `apps/frontend/Dockerfile` (the frontend's copies `apps/frontend/.output`, so `nuxt build` runs first); pushing a tag `v<version>` runs the CI and then `.github/workflows/release.yml`, which pushes both as `:<version>`, `:<commit>` and `:latest`.
