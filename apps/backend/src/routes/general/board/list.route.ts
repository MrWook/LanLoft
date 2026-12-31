import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listBoardPayloadSchema } from '@repo/shared/src/api/general/board/listBoard.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'
import canModerateBoard, {
  BOARD_MODERATE_PERMISSION,
} from './helper/canModerateBoard'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The lost and found and lending board: open posts, posts resolved within the last day and every lent post',
    tags: ['board'],
    response: {
      200: listBoardPayloadSchema,
    },
  }
  fastify.get(
    '/',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'boardList',
        checkedPermissions: [BOARD_MODERATE_PERMISSION],
      },
    },
    async (request) => {
      // once per request, the answer is the same for every post
      const isModerator = await canModerateBoard(fastify.db, request.user)
      const rows = await new BoardPostsRepository(fastify.db).findVisible(
        new Date(),
      )

      return {
        posts: rows.map((row) => {
          const borrower =
            // the left join finds the borrower's name whenever it finds the borrower
            row.borrowerId === null || row.borrowerUsername === null
              ? null
              : {
                  id: row.borrowerId,
                  displayName: row.borrowerNickname ?? row.borrowerUsername,
                }

          return {
            id: row.id,
            kind: row.kind,
            title: row.title,
            body: row.body,
            resolvedAt: row.resolvedAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
            author: {
              id: row.authorId,
              displayName: row.authorNickname ?? row.authorUsername,
            },
            borrower,
            // a deleted borrower leaves the date behind, but the post is available again
            lentAt: borrower ? (row.lentAt?.toISOString() ?? null) : null,
            canManage: isModerator || row.authorId === request.user?.userId,
          }
        }),
      }
    },
  )
}

export default routes
