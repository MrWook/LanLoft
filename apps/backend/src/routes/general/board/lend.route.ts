import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  BoardPostKind,
  boardPostParamsSchema,
} from '@repo/shared/src/api/general/board/boardFields.schema'
import { lendBoardPostBodySchema } from '@repo/shared/src/api/general/board/lendBoardPost.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import UsersRepository from '../../../db/repository/Users'
import loadPostOf from './helper/loadPostOf'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set who borrowed a lend post, or mark it as returned (borrowerUserId null). Only the owner or a moderator may',
    tags: ['board'],
    params: boardPostParamsSchema,
    body: lendBoardPostBodySchema,
    response: {
      200: emptyResponseTypebox,
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/lend',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'boardLend',
        liveUpdateTopics: [LiveUpdateTopic.BOARD],
      },
    },
    async (request) => {
      const { id } = request.params
      const { borrowerUserId } = request.body
      const post = await loadPostOf(fastify, request.user, id, 'boardLend')

      if (borrowerUserId !== null) {
        if (
          post.kind !== BoardPostKind.LEND ||
          post.resolvedAt !== null ||
          borrowerUserId === post.userId
        ) {
          throw fastify.customErrors.boardLendInvalid({ origin: 'boardLend' })
        }

        if (!(await new UsersRepository(fastify.db).findById(borrowerUserId))) {
          throw fastify.customErrors.userNotFound({ origin: 'boardLend' })
        }
      }

      await new BoardPostsRepository(fastify.db).setBorrower(
        id,
        borrowerUserId,
        new Date(),
      )
    },
  )
}

export default routes
