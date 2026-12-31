import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  BoardPostKind,
  boardPostParamsSchema,
} from '@repo/shared/src/api/general/board/boardFields.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import Cooldowns from './helper/Cooldowns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const BORROW_REQUEST_COOLDOWN_MS = 5 * 60 * 1000

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  // Every request pings the owner, so one asker may ask for one post once in five minutes. Only a request that passed
  // the checks starts the cooldown, so a refused one (an unknown post, one already lent) doesn't block the real one,
  // as a rate limit that counts every request would.
  const cooldowns = new Cooldowns(BORROW_REQUEST_COOLDOWN_MS)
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
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(
        fastify,
        request,
        'boardBorrowRequest',
      )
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

      if (
        !cooldowns.tryStart(
          `${userId.toString()}-${request.params.id.toString()}`,
        )
      ) {
        throw fastify.customErrors.tooManyRequests({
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
