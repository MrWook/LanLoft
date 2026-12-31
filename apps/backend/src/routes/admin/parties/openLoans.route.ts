import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { openLoansPayloadSchema } from '@repo/shared/src/api/admin/parties/openLoans.schema'
import BoardPostsRepository from '../../../db/repository/BoardPosts'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the things of the board that are lent out, which the archive deletes',
    tags: ['parties'],
    response: {
      200: openLoansPayloadSchema,
    },
  }
  fastify.get(
    '/open-loans',
    {
      schema,
      // The archive dialog shows them before the wipe, so whoever may archive may see them, whether or not they may
      // read the board.
      config: { isPermissionNeeded: true, name: 'partiesArchive' },
    },
    async () => {
      const rows = await new BoardPostsRepository(fastify.db).findLent()
      return {
        loans: rows.map((row) => ({
          id: row.id,
          title: row.title,
          owner: row.ownerNickname ?? row.ownerUsername,
          borrower: row.borrowerNickname ?? row.borrowerUsername,
          lentAt: row.lentAt?.toISOString() ?? null,
        })),
      }
    },
  )
}

export default routes
