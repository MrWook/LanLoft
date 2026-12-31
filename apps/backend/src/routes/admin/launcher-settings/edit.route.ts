import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editLauncherSettingsBodySchema,
  LAUNCHER_BASE_KEYS,
  listLauncherSettingsPayloadSchema,
} from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import LauncherSettingsRepository from '../../../db/repository/LauncherSettings'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Replace the settings of the launcher.ini, a key left out is deleted',
    tags: ['launcher-settings'],
    body: editLauncherSettingsBodySchema,
    response: {
      200: listLauncherSettingsPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'launcherSettingsEdit' },
    },
    async (request) => {
      const keys = request.body.map(({ key }) => key)
      if (new Set(keys).size !== keys.length) {
        throw fastify.customErrors.launcherSettingDuplicateKey({
          origin: 'launcherSettingsEdit',
        })
      }
      // The launcher needs the base keys, so a list without one would break it.
      if (!LAUNCHER_BASE_KEYS.every((baseKey) => keys.includes(baseKey))) {
        throw fastify.customErrors.launcherSettingBaseKeyMissing({
          origin: 'launcherSettingsEdit',
        })
      }
      const repository = new LauncherSettingsRepository(fastify.db)
      await repository.replaceAll(request.body)
      return await repository.findAll()
    },
  )
}

export default routes
