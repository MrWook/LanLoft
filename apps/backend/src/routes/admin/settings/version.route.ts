import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { versionPayloadSchema } from '@repo/shared/src/api/admin/settings/version.schema'
import compareVersions from '../../../helper/compareVersions'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The running version and the latest release',
    tags: ['settings'],
    response: {
      200: versionPayloadSchema,
    },
  }
  fastify.get(
    '/version',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsVersion',
      },
    },
    async () => {
      const current = fastify.config.APP_VERSION
      const latest = await fastify.latestRelease.find()
      // A build without a release version (dev) compares as null, so it never claims an update
      const isUpdateAvailable =
        latest !== null && (compareVersions(latest, current) ?? 0) > 0
      return {
        current,
        latest,
        isUpdateAvailable,
        releaseUrl:
          latest === null
            ? null
            : `https://github.com/MrWook/LanLoft/releases/tag/v${latest}`,
      }
    },
  )
}

export default routes
