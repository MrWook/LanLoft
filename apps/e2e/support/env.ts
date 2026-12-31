import fs from 'node:fs'
import path from 'node:path'

// Optional local overrides, see .env.example. Variables that are already set win over the file.
const envFile = path.join(__dirname, '../.env')
if (fs.existsSync(envFile)) {
  process.loadEnvFile(envFile)
}

// The e2e suite never starts the app itself, it runs against an environment that is already up
// (e.g. `bun run dev` or `docker compose up -d`). Everything that differs between environments is read from here.
export const env = {
  baseUrl: process.env.E2E_BASE_URL ?? 'http://localhost:6100',
  apiUrl: process.env.E2E_API_URL ?? 'http://localhost:6101',
  adminUsername: process.env.E2E_ADMIN_USERNAME ?? 'admin',
  adminPassword: process.env.E2E_ADMIN_PASSWORD ?? '',
}

export const ADMIN_STORAGE_STATE = path.join(__dirname, '../.auth/admin.json')
