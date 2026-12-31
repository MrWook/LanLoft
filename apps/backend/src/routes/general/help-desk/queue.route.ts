import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import toTicketEntry from './helper/toTicketEntry'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The help desk tickets that are not closed, oldest first',
    tags: ['help-desk'],
    response: {
      200: listHelpDeskPayloadSchema,
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'helpDeskQueue',
      },
    },
    async () => {
      const rows = await new HelpDeskTicketsRepository(
        fastify.db,
      ).findUnclosed()
      return { tickets: rows.map(toTicketEntry) }
    },
  )
}

export default routes
