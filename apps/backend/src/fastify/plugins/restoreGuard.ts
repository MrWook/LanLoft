import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { isRestoreRunning } from '../../services/backup/restoreLock'

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

// While a restore drops and imports the tables, a write would fail halfway or land in a table the import replaces a
// moment later, so every write is refused until the server restarted on the restored data. Reads still answer, so the
// open pages keep showing something until the reload.
const restoreGuardPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('onRequest', async (request) => {
    if (READ_METHODS.has(request.method) || !isRestoreRunning()) {
      return
    }
    throw fastify.customErrors.restoreRunning({
      origin: request.routeOptions.config.name,
    })
  })
}

export default fastifyPlugin(restoreGuardPlugin)
