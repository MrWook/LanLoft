import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  BoardPostKind,
  boardPostParamsSchema,
} from '@repo/shared/src/api/general/board/boardFields.schema'
import { editBoardPostBodySchema } from '@repo/shared/src/api/general/board/editBoardPost.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import emptyToNull from './helper/emptyToNull'
import loadPostOf from './helper/loadPostOf'
import { BOARD_MODERATE_PERMISSION } from './helper/canModerateBoard'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Change a post of the board, resolve it or open it again. Only the owner or a moderator may',
    tags: ['board'],
    params: boardPostParamsSchema,
    body: editBoardPostBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'boardEdit',
        checkedPermissions: [BOARD_MODERATE_PERMISSION],
        liveUpdateTopics: [LiveUpdateTopic.BOARD],
      },
    },
    async (request) => {
      const { id } = request.params
      const { kind, title, body, resolved } = request.body
      const post = await loadPostOf(fastify, request.user, id, 'boardEdit')

      // A loan never drops out of sight: while the thing is lent out the post can neither be resolved nor turned into
      // another kind, the owner marks it as returned first
      const requireNoLoan = kind !== BoardPostKind.LEND || resolved
      if (requireNoLoan && post.borrowerUserId !== null) {
        throw fastify.customErrors.boardLoanActive({ origin: 'boardEdit' })
      }

      const repo = new BoardPostsRepository(fastify.db)
      const updated = await repo.update(
        id,
        {
          kind,
          title: title.trim(),
          body: emptyToNull(body),
          // resolving again keeps the date, so the 24 hours do not restart
          resolvedAt: resolved ? (post.resolvedAt ?? new Date()) : null,
        },
        requireNoLoan,
      )
      if (!updated) {
        // a lend or a delete landed after the read above
        const current = await repo.findById(id)
        if (!current) {
          throw fastify.customErrors.notFound({ origin: 'boardEdit' })
        }
        throw fastify.customErrors.boardLoanActive({ origin: 'boardEdit' })
      }
    },
  )
}

export default routes
