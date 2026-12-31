import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { dutyUsersPayloadSchema } from '@repo/shared/src/api/general/duty/dutyUsers.schema'
import UsersRepository from '../../../db/repository/Users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The active users a shift of the duty rota can be assigned to, sorted by their name',
    tags: ['duty'],
    response: {
      200: dutyUsersPayloadSchema,
    },
  }
  fastify.get(
    '/users',
    {
      schema,
      // The picker of the shift dialog reads it. It shares the permission to plan a shift, so whoever plans the rota
      // gets the people to plan with, without the admin user list and its account details.
      config: { isPermissionNeeded: true, name: 'dutyCreate' },
    },
    async () => {
      const users = await new UsersRepository(fastify.db).findByStatus(
        UserStatus.ACTIVE,
      )
      return {
        users: users
          .map(({ id, username, nickname }) => ({
            id,
            displayName: nickname ?? username,
          }))
          .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      }
    },
  )
}

export default routes
