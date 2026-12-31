import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { nowDutyPayloadSchema } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import DutyShiftsRepository, {
  type DutyShiftRow,
} from '../../../db/repository/DutyShifts'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import toDisplayName from './helper/toDisplayName'

const toEntry = (row: DutyShiftRow) => ({
  title: row.title,
  displayName: toDisplayName(row),
  start: row.start.toISOString(),
  end: row.end.toISOString(),
})

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The shifts running now and the next one, for the public big screen. It leaves out the notes and shows only the count of open help desk tickets',
    tags: ['duty'],
    response: {
      200: nowDutyPayloadSchema,
    },
  }
  fastify.get(
    '/now',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'dutyNow',
      },
    },
    async () => {
      const [{ running, next }, openTickets] = await Promise.all([
        new DutyShiftsRepository(fastify.db).findRunningAndNext(new Date()),
        new HelpDeskTicketsRepository(fastify.db).countOpen(),
      ])

      return {
        running: running.map(toEntry),
        next: next ? toEntry(next) : null,
        openTickets,
      }
    },
  )
}

export default routes
