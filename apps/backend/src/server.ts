import Fastify from 'fastify'
import { ajvFilePlugin } from '@fastify/multipart'
import { stdTimeFunctions, stdSerializers } from 'pino'
import path from 'node:path'
import pluginAutoload from '@fastify/autoload'
import pluginRegister from './fastify/plugins'
import PlayingService from './services/Playing'
import PlayingRepository from './db/repository/Playing'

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

    ajv: {
      // Adds the file plugin to help @fastify/swagger schema generation
      plugins: [ajvFilePlugin],
    },
  })

  await fastify.register(pluginRegister)

  await fastify.decorate(
    'playingService',
    new PlayingService(new PlayingRepository(fastify.db)),
  )

  await fastify.register(pluginAutoload, {
    dir: path.join(__dirname, 'routes'),
    matchFilter: /.*.route.ts/,
    options: {
      prefix: 'api',
    },
    autoHooks: true,
    autoHooksPattern: /.*.hook.ts/,
    cascadeHooks: true,
  })

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  fastify.get('/.well-known/server-health', async () => {})

  // setTimeout(() => {
  //   const someRoutes = Array.from(fastify.routes)
  //     .map(([, entry]) => {
  //       return entry
  //         .filter((subEntry) => {
  //           return subEntry.method !== 'HEAD'
  //         })
  //         .map((subEntry) => {
  //           return `${subEntry.method} ${subEntry.path}`
  //         })
  //     })
  //     .flat()
  //   console.log(someRoutes)
  // }, 2000)
  await fastify.ready()
  fastify.swagger()
  return fastify
}

export default createServer
