import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { formatLauncherIni } from '@repo/shared/src/api/admin/launcherSettings/launcherIni'
import LauncherSettingsRepository from '../db/repository/LauncherSettings'

// The ETI launchers fetch this file without a session, through the proxy's `/launcher.ini`.
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/launcher.ini',
    {
      schema: { description: 'The launcher.ini of the ETI game launchers' },
      config: { isPermissionNeeded: false, name: 'launcherIni' },
    },
    async (_request, reply) => {
      const repository = new LauncherSettingsRepository(fastify.db)
      const settings = await repository.findAll()
      // A changed setting has to reach the launchers at once, so no cache keeps the old file.
      reply
        .type('text/plain; charset=utf-8')
        .header('cache-control', 'no-store')
      return formatLauncherIni(settings)
    },
  )
}

export default routes
