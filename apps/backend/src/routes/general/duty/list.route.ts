import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listDutyPayloadSchema } from '@repo/shared/src/api/general/duty/listDuty.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import toDisplayName from './helper/toDisplayName'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The shifts of the orga duty rota, sorted by their start',
    tags: ['duty'],
    response: {
      200: listDutyPayloadSchema,
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyList',
      },
    },
    async () => {
      const rows = await new DutyShiftsRepository(fastify.db).findAll()

      return {
        shifts: rows.map((row) => ({
          id: row.id,
          title: row.title,
          user:
            row.userId === null
              ? null
              : { id: row.userId, displayName: toDisplayName(row)! },
          start: row.start.toISOString(),
          end: row.end.toISOString(),
          note: row.note,
          offered: row.offeredAt !== null,
        })),
      }
    },
  )
}

export default routes
