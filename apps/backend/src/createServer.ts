import Fastify from 'fastify'
import { ajvFilePlugin } from '@fastify/multipart'
import { stdTimeFunctions, stdSerializers } from 'pino'
import path from 'node:path'
import pluginAutoload from '@fastify/autoload'
import { sql } from 'drizzle-orm'
import pluginRegister from './fastify/plugins'
import PlayingService from './services/Playing'
import PlayingRepository from './db/repository/Playing'
import GameServersRepository from './db/repository/GameServers'
import GameSearchRepository from './db/repository/GameSearch'
import GamedigGameServerPoll from './helper/GamedigGameServerPoll'
import GameSearchCloser from './helper/GameSearchCloser'
import StalePlayingRemover from './helper/StalePlayingRemover'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface CreateServerOptions {
  // Only the running app (src/startServer.ts) polls the game servers, the tests and the
  // visual regression tests keep the server info they stored
  pollGameServers?: boolean
  // Only the running app closes the stale game searches, the tests and the visual regression
  // tests keep the searches they seeded
  closeStaleGameSearches?: boolean
  // Only the running app deletes the playing records of the machines that stopped reporting, the visual regression
  // tests keep the ones they seeded
  removeStalePlaying?: boolean
}

const createServer = async ({
  pollGameServers = false,
  closeStaleGameSearches = false,
  removeStalePlaying = false,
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

  // healthy once the database answers, so a container check sees a backend that lost it
  fastify.get('/.well-known/server-health', async () => {
    await fastify.db.execute(sql`select 1`)
  })

  if (pollGameServers) {
    const gamedigGameServerPoll = new GamedigGameServerPoll(
      new GameServersRepository(fastify.db),
      {
        log: fastify.log,
        onPolled: () => {
          fastify.liveUpdates.publish([LiveUpdateTopic.GAME_SERVERS])
        },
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

  if (closeStaleGameSearches) {
    const gameSearchCloser = new GameSearchCloser(
      new GameSearchRepository(fastify.db),
      {
        onClosed: () => {
          fastify.liveUpdates.publish([LiveUpdateTopic.GAME_SEARCH])
        },
        onError: (error) => {
          fastify.log.error(
            { err: error },
            'Closing stale game searches failed',
          )
        },
      },
    )
    fastify.addHook('onListen', async () => {
      // closes what went stale while the app was down, not awaited as nothing waits for it
      void gameSearchCloser.closeNow()
      gameSearchCloser.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running close still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await gameSearchCloser.stop()
    })
  }

  if (removeStalePlaying) {
    const stalePlayingRemover = new StalePlayingRemover(
      fastify.playingService,
      (error) => {
        fastify.log.error({ err: error }, 'Removing stale playing failed')
      },
    )
    fastify.addHook('onListen', async () => {
      // removes what went stale while the app was down, not awaited as nothing waits for it
      void stalePlayingRemover.removeNow()
      stalePlayingRemover.start()
    })
    // runs before the onClose hook of the drizzle plugin, see the game search closer
    fastify.addHook('onClose', async () => {
      await stalePlayingRemover.stop()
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
