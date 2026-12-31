import createServer from './createServer'

const startServer = async () => {
  const server = await createServer({
    pollGameServers: true,
    closeStaleGameSearches: true,
  })
  try {
    await server.listen({
      port: 3000,
      ...(process.env.APP_ENV && { host: '0.0.0.0' }),
    })
    server.log.info(`Server listening on http://localhost:3000`)
  } catch (err) {
    server.log.error(err)
    process.exit(1)
  }
  const listeners = ['SIGINT', 'SIGTERM']
  listeners.forEach((signal) => {
    process.on(signal, () => {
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
