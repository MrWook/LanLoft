import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  BoardPostKind,
  boardPostParamsSchema,
} from '@repo/shared/src/api/general/board/boardFields.schema'
import { lendBoardPostBodySchema } from '@repo/shared/src/api/general/board/lendBoardPost.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import BoardPostsRepository, {
  isMissingBoardBorrower,
} from '../../../db/repository/BoardPosts'
import UsersRepository from '../../../db/repository/Users'
import loadPostOf from './helper/loadPostOf'
import { BOARD_MODERATE_PERMISSION } from './helper/canModerateBoard'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set who borrowed a lend post, or mark it as returned (borrowerUserId null). Only the owner or a moderator may',
    tags: ['board'],
    params: boardPostParamsSchema,
    body: lendBoardPostBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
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
        checkedPermissions: [BOARD_MODERATE_PERMISSION],
        liveUpdateTopics: [LiveUpdateTopic.BOARD],
      },
    },
    async (request) => {
      const { id } = request.params
      const { borrowerUserId } = request.body
      const post = await loadPostOf(fastify, request, id, 'boardLend')

      const repo = new BoardPostsRepository(fastify.db)
      if (borrowerUserId === null) {
        const isReturned = await repo.markReturned(id)
        if (!isReturned) {
          // nothing was lent, or a return or a delete landed after the read above
          const current = await repo.findById(id)
          if (!current) {
            throw fastify.customErrors.notFound({ origin: 'boardLend' })
          }
          throw fastify.customErrors.boardNotLent({ origin: 'boardLend' })
        }
        return
      }

      // a new borrower only after a return, so one loan never silently replaces another
      if (post.borrowerUserId !== null) {
        throw fastify.customErrors.boardLoanActive({ origin: 'boardLend' })
      }
      if (
        post.kind !== BoardPostKind.LEND ||
        post.resolvedAt !== null ||
        borrowerUserId === post.userId
      ) {
        throw fastify.customErrors.boardLendInvalid({ origin: 'boardLend' })
      }

      // only an active user is an attendee the owner can pick, so a disabled one is not found either
      const borrower = await new UsersRepository(fastify.db).findById(
        borrowerUserId,
      )
      if (borrower?.status !== UserStatus.ACTIVE) {
        throw fastify.customErrors.userNotFound({ origin: 'boardLend' })
      }

      let lent: boolean
      try {
        lent = await repo.lend(id, borrowerUserId, new Date())
      } catch (error) {
        // the borrower was deleted after the check above
        if (isMissingBoardBorrower(error)) {
          throw fastify.customErrors.userNotFound({ origin: 'boardLend' })
        }
        throw error
      }
      if (!lent) {
        // another lend, an edit or a delete landed after the read above
        const current = await repo.findById(id)
        if (!current) {
          throw fastify.customErrors.notFound({ origin: 'boardLend' })
        }
        if (current.borrowerUserId !== null) {
          throw fastify.customErrors.boardLoanActive({ origin: 'boardLend' })
        }
        throw fastify.customErrors.boardLendInvalid({ origin: 'boardLend' })
      }
    },
  )
}

export default routes
