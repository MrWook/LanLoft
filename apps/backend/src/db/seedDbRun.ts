import Fastify from 'fastify'
import pluginEnv from '../fastify/plugins/env'
import pluginDrizzle from '../fastify/plugins/drizzle'

// Boots only the server's env and database plugins, so the script reads the same .env with the same defaults, opens
// the pool with the server's mysql settings, migrates and seeds only an empty database, as a start of the server does.
const run = async () => {
  const fastify = Fastify({ logger: true })
  await fastify.register(pluginEnv)
  await fastify.register(pluginDrizzle)
  await fastify.close()
}

run().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
