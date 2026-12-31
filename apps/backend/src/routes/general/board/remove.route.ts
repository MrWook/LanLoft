import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { boardPostParamsSchema } from '@repo/shared/src/api/general/board/boardFields.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import loadPostOf from './helper/loadPostOf'
import { BOARD_MODERATE_PERMISSION } from './helper/canModerateBoard'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a post from the board. Only the owner or a moderator may',
    tags: ['board'],
    params: boardPostParamsSchema,
    response: {
      200: emptyResponseTypebox,
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'boardDelete',
        checkedPermissions: [BOARD_MODERATE_PERMISSION],
        liveUpdateTopics: [LiveUpdateTopic.BOARD],
      },
    },
    async (request) => {
      const { id } = request.params
      await loadPostOf(fastify, request.user, id, 'boardDelete')
      await new BoardPostsRepository(fastify.db).remove(id)
    },
  )
}

export default routes
