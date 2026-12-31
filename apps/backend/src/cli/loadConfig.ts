import Fastify from 'fastify'
import pluginEnv from '../fastify/plugins/env'

// Registers only the env plugin on a bare Fastify, so a command line tool reads the same .env with the same defaults
// as the server without opening the database pool.
const loadConfig = async () => {
  const fastify = Fastify({ logger: false })
  await fastify.register(pluginEnv)
  const { config } = fastify
  await fastify.close()
  return config
}

export default loadConfig
