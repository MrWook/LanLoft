// Loaded before createServer, which reads APP_LOG_LEVEL and APP_TRUST_PROXY while it builds Fastify, before
// @fastify/env loads the .env for every other key.
import 'dotenv/config'
import createServer from './createServer'

const startServer = async () => {
  let server: Awaited<ReturnType<typeof createServer>>
  try {
    // fails as well when the database isn't reachable yet, the restart policy of the container then tries again
    server = await createServer({
      pollGameServers: true,
      closeStaleGameSearches: true,
      remindTimetable: true,
      remindHelpDesk: true,
      remindDuty: true,
      reopenShop: true,
      sendWebhooks: true,
      sendScheduledAnnouncements: true,
      pruneAuditLog: true,
      sweepMarkupImages: true,
      watchStorage: true,
      syncLanServer: true,
    })
  } catch (err) {
    console.error(err)
    process.exit(1)
  }
  const port = server.config.APP_PORT
  try {
    await server.listen({
      port,
      ...(process.env.APP_ENV && { host: '0.0.0.0' }),
    })
    server.log.info(`Server listening on http://localhost:${port}`)
  } catch (err) {
    server.log.error(err)
    process.exit(1)
  }
  // a double Ctrl+C or a SIGTERM after a SIGINT would close the server a second time while the first close runs
  let isClosing = false
  const listeners = ['SIGINT', 'SIGTERM']
  listeners.forEach((signal) => {
    process.on(signal, () => {
      if (isClosing) {
        return
      }
      isClosing = true
      server
        .close()
        .then(() => {
          process.exit(0)
        })
        .catch((error: unknown) => {
          server.log.error({ err: error }, 'Shutting down the server failed')
          process.exit(1)
        })
    })
  })
}

// eslint-disable-next-line @typescript-eslint/no-floating-promises
startServer()
