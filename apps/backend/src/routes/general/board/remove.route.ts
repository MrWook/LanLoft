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
      400: { $ref: 'HttpError' },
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
      const post = await loadPostOf(fastify, request, id, 'boardDelete')
      // like the edit, a lent thing keeps its post until it is marked as returned
      if (post.borrowerUserId !== null) {
        throw fastify.customErrors.boardLoanActive({ origin: 'boardDelete' })
      }

      const repo = new BoardPostsRepository(fastify.db)
      const isRemoved = await repo.remove(id)
      if (!isRemoved) {
        // a lend or a delete landed after the read above
        const current = await repo.findById(id)
        if (!current) {
          throw fastify.customErrors.notFound({ origin: 'boardDelete' })
        }
        throw fastify.customErrors.boardLoanActive({ origin: 'boardDelete' })
      }
    },
  )
}

export default routes
