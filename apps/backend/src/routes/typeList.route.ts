import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { typeListPayloadSchema } from '@repo/shared/src/api/typeList.schema'
import PermissionGroupsRepository from '../db/repository/PermissionGroups'

const schema = {
  description: 'List all types',
  response: {
    200: typeListPayloadSchema,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/types',
    { schema, config: { isPermissionNeeded: false, name: 'typeList' } },
    async () => {
      const permissionGroupsRepository = new PermissionGroupsRepository(
        fastify.db,
      )

      const permissionGroups = await permissionGroupsRepository.findAll()
      return {
        permissionGroups,
      }
    },
  )
}

export default routes
