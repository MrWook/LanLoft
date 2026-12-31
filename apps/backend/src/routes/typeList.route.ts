import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { UserStatus } from '@repo/shared/src/db/schema/users'
import { selectPermissionGroupsSchema } from '@repo/shared/src/db/schema/permissionGroups'
import PermissionGroupsRepository from '../db/repository/PermissionGroups'

const schema = {
  description: 'List all types',
  response: {
    200: Type.Object({
      permissionGroups: selectPermissionGroupsSchema,
      userStatus: Type.Array(Type.Enum(UserStatus)),
    }),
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
        userStatus: Object.values(UserStatus),
      }
    },
  )
}

export default routes
