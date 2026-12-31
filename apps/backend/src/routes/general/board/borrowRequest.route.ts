import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  BoardPostKind,
  boardPostParamsSchema,
} from '@repo/shared/src/api/general/board/boardFields.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Ask the owner of a free lend post to lend it, which sends them a notification',
    tags: ['board'],
    params: boardPostParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/borrow-request',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'boardBorrowRequest',
        // Every request pings the owner, so one asker may ask for one post once in five minutes. The in-process rate
        // limit keyed by asker and post does this without a table of requests: the cooldown is lost on a restart,
        // which at worst allows one more ping. The authentication hook runs before the one of the limit, so the user
        // is known here.
        rateLimit: {
          max: 1,
          timeWindow: '5 minutes',
          keyGenerator: (request) =>
            `borrow-request-${request.user?.userId.toString() ?? request.ip}-${String((request.params as { id?: unknown }).id)}`,
        },
      },
    },
    async (request) => {
      const { userId } = request.user!
      const post = await new BoardPostsRepository(fastify.db).findById(
        request.params.id,
      )
      if (!post) {
        throw fastify.customErrors.notFound({ origin: 'boardBorrowRequest' })
      }

      if (
        post.kind !== BoardPostKind.LEND ||
        post.borrowerUserId !== null ||
        post.resolvedAt !== null ||
        post.userId === userId
      ) {
        throw fastify.customErrors.boardLendInvalid({
          origin: 'boardBorrowRequest',
        })
      }

      const asker = await new UsersRepository(fastify.db).findById(userId)
      await fastify.notifier.notify(
        [post.userId],
        NotificationKey.BOARD_BORROW_REQUEST,
        {
          title: post.title,
          displayName: asker?.nickname ?? asker?.username ?? '',
        },
        userId,
      )
    },
  )
}

export default routes
