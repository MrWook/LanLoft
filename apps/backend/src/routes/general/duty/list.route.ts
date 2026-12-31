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
        shifts: rows.map((row) => {
          // the left join finds the user's name whenever it finds the user
          const displayName = toDisplayName(row)

          return {
            id: row.id,
            title: row.title,
            user:
              row.userId === null || displayName === null
                ? null
                : { id: row.userId, displayName },
            start: row.start.toISOString(),
            end: row.end.toISOString(),
            note: row.note,
            offered: row.offeredAt !== null,
            seriesId: row.seriesId,
          }
        }),
      }
    },
  )
}

export default routes
