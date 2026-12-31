import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import createServer from '../../src/createServer'
import createMariaDbContainer from '../setup/createMariaDbContainer'
import seedExampleData from './seedExampleData'

// The backend of the visual regression tests (apps/e2e/playwright.visual.config.ts starts it as a webServer):
// a throwaway MariaDB with the seed plus fixed example data, so the screenshots never depend on the
// data of a dev environment. Stops the database again on SIGINT/SIGTERM; if this process gets killed instead,
// the Testcontainers reaper removes the container.
const startVisualServer = async () => {
  const port = Number(process.env.VISUAL_API_PORT)
  const frontendUrl = process.env.VISUAL_FRONTEND_URL
  const adminPassword = process.env.VISUAL_ADMIN_PASSWORD
  if (!port || !frontendUrl || !adminPassword) {
    throw new Error(
      'VISUAL_API_PORT, VISUAL_FRONTEND_URL and VISUAL_ADMIN_PASSWORD have to be set',
    )
  }

  const container = await createMariaDbContainer(
    'TESTCONTAINERS_VISUAL_MARIADB_PORT',
  ).start()

  // set explicitly, so nothing comes from a local .env
  process.env.APP_PORT = String(port)
  process.env.APP_FRONTEND = frontendUrl
  process.env.APP_MYSQL_DATABASE = container.getDatabase()
  process.env.APP_MYSQL_HOST = container.getHost()
  process.env.APP_MYSQL_USER = container.getUsername()
  process.env.APP_MYSQL_PASSWORD = container.getUserPassword()
  process.env.APP_MYSQL_PORT = String(container.getPort())
  process.env.APP_ENV = 'visual'
  process.env.APP_JWT_SECRET = 'visual-secret'
  // the server empties the upload folder's .incoming on boot, which must not be the one of a running dev server;
  // the seeded files show the game covers of src/public
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'lanloft-visual-'))
  process.env.APP_UPLOAD_DIR = uploadDir

  // migrates and seeds the empty database
  const server = await createServer()
  await seedExampleData(server.db, adminPassword)
  await server.listen({ port })

  const stop = async () => {
    await server.close()
    await container.stop()
    await rm(uploadDir, { recursive: true, force: true })
  }
  const listeners = ['SIGINT', 'SIGTERM']
  listeners.forEach((signal) => {
    process.once(signal, () => {
      stop()
        .then(() => {
          process.exit(0)
        })
        .catch((error: unknown) => {
          server.log.error({ err: error }, 'Stopping the visual server failed')
          process.exit(1)
        })
    })
  })
}

startVisualServer().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
