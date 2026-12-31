import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { storageUsageSchema } from '@repo/shared/src/api/admin/settings/storage.schema'
import { readStorageUsage } from '../../../services/storage/storageUsage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The sizes of the disk, the uploads and the database',
    tags: ['settings'],
    response: {
      200: storageUsageSchema,
    },
  }
  fastify.get(
    '/storage',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsStorage',
      },
    },
    async () => await readStorageUsage(fastify),
  )
}

export default routes
