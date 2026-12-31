import Fastify from 'fastify'
import { stdTimeFunctions, stdSerializers } from 'pino'
import pluginRegister from './plugins'
import routeRegister from './routes'

const createServer = async () => {
  const formatters = {
    level(label: string) {
      return { level: label }
    },
  }
  const fastify = Fastify({
    logger: {
      timestamp: stdTimeFunctions.isoTime,
      base: undefined,
      messageKey: 'message',

      formatters,
      serializers: {
        error: stdSerializers.err,
      },
    },
  })

  await fastify.register(pluginRegister)

  await fastify.register(routeRegister)

  await fastify.ready()
  fastify.swagger()
  return fastify
}

export default createServer
