import {
  FastifyPluginAsyncTypebox,
  Static,
  Type,
} from '@fastify/type-provider-typebox'
import { selectPermissionGroupsSchema } from '@repo/shared/src/db/schema/permissionGroups'
import PermissionGroupsRepository from '../db/repository/PermissionGroups'

const typeListPayload = Type.Object({
  permissionGroups: selectPermissionGroupsSchema,
})

export type TypeListPayload = Static<typeof typeListPayload>

const schema = {
  description: 'List all types',
  response: {
    200: typeListPayload,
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
