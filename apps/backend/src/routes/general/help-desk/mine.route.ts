import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import toTicketEntry from './helper/toTicketEntry'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The help desk tickets of the requesting user, newest first',
    tags: ['help-desk'],
    response: {
      200: listHelpDeskPayloadSchema,
    },
  }
  fastify.get(
    '/mine',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'helpDeskMine',
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'helpDeskMine')
      const rows = await new HelpDeskTicketsRepository(fastify.db).findByUser(
        userId,
      )
      return { tickets: rows.map(toTicketEntry) }
    },
  )
}

export default routes
