import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { pendingCountPayloadSchema } from '@repo/shared/src/api/admin/users/pendingCount.schema'
import UsersRepository from '../../../db/repository/Users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Count the sign-ups waiting for approval',
    tags: ['Users'],
    response: {
      200: pendingCountPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/pending-count',
    { schema, config: { isPermissionNeeded: true, name: 'usersPendingCount' } },
    async () => {
      const usersRepository = new UsersRepository(fastify.db)

      const count = await usersRepository.countByStatus(UserStatus.REGISTERED)
      return { count }
    },
  )
}

export default routes
