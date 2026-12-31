import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listLauncherSettingsPayloadSchema } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import LauncherSettingsRepository from '../../../db/repository/LauncherSettings'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the settings of the launcher.ini in their order',
    tags: ['launcher-settings'],
    response: {
      200: listLauncherSettingsPayloadSchema,
    },
  }

  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'launcherSettingsList' },
    },
    async () => await new LauncherSettingsRepository(fastify.db).findAll(),
  )
}

export default routes
