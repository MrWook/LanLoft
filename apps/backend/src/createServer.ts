import Fastify from 'fastify'
import { ajvFilePlugin } from '@fastify/multipart'
import { stdTimeFunctions, stdSerializers } from 'pino'
import path from 'node:path'
import pluginAutoload from '@fastify/autoload'
import pluginRegister from './fastify/plugins'
import PlayingService from './services/Playing'
import PlayingRepository from './db/repository/Playing'
import GameServersRepository from './db/repository/GameServers'
import GamedigGameServerPoll from './helper/GamedigGameServerPoll'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface CreateServerOptions {
  // Only the running app (src/startServer.ts) polls the game servers, the tests and the
  // visual regression tests keep the server info they stored
  pollGameServers?: boolean
}

const createServer = async ({
  pollGameServers = false,
}: CreateServerOptions = {}) => {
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
      // @ts-expect-error
      plugins: [ajvFilePlugin],
    },
  })

  await fastify.register(pluginRegister)

  fastify.decorate(
    'playingService',
    new PlayingService(new PlayingRepository(fastify.db)),
  )
  fastify.playingService.onUpdate(async () => {
    fastify.liveUpdates.publish([LiveUpdateTopic.PLAYING])
  })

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

  if (pollGameServers) {
    const gamedigGameServerPoll = new GamedigGameServerPoll(
      new GameServersRepository(fastify.db),
      () => {
        fastify.liveUpdates.publish([LiveUpdateTopic.GAME_SERVERS])
      },
    )
    let firstPoll: Promise<void> | undefined
    fastify.addHook('onListen', async () => {
      // the stored info is from before the start, not awaited as unreachable servers take a while
      firstPoll = gamedigGameServerPoll
        .handlePolling()
        .catch((error: unknown) => {
          fastify.log.error({ err: error }, 'Polling the game servers failed')
        })
      await gamedigGameServerPoll.startPoll()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running poll still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await gamedigGameServerPoll.stopPoll()
      await firstPoll
    })
  }

  // setTimeout(() => {
  // const someRoutes = Array.from(fastify.routes)
  //   .map(([, entry]) => {
  //     return entry
  //       .filter((subEntry) => {
  //         return subEntry.method !== 'HEAD'
  //       })
  //       .map((subEntry) => {
  //         return `${subEntry.method} ${subEntry.path}`
  //       })
  //   })
  //   .flat()
  // console.log(someRoutes)
  // }, 2000)
  await fastify.ready()
  fastify.swagger()
  return fastify
}

export default createServer
