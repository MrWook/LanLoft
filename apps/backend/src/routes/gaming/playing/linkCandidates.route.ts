import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { linkCandidatesPayloadSchema } from '@repo/shared/src/api/gaming/playing/playerLink.schema'
import UsersRepository from '../../../db/repository/Users'

const schema = {
  description: 'List the users a player can be linked to',
  tags: ['playing'],
  response: {
    200: linkCandidatesPayloadSchema,
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'GET',
    url: '/link-candidates',
    schema,
    config: { isPermissionNeeded: true, name: 'playingLinkEdit' },
    handler: async () => {
      const users = await new UsersRepository(fastify.db).findByStatus(
        UserStatus.ACTIVE,
      )
      // the same name the playing list then shows for the linked player
      return users
        .map((user) => ({ id: user.id, name: user.nickname ?? user.username }))
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'accent' }),
        )
    },
  })
}

export default routes
