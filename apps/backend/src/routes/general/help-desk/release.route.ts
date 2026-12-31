import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { helpDeskTicketParamsSchema } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import { HELP_DESK_HANDLE_PERMISSION } from './helper/canHandleTickets'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Hand a claimed help desk ticket back to the queue',
    tags: ['help-desk'],
    params: helpDeskTicketParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/release',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        // The permission of the claim, so whoever may claim may also hand back their own claim.
        name: HELP_DESK_HANDLE_PERMISSION,
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
      },
    },
    async (request) => {
      const { userId } = request.user!
      const tickets = new HelpDeskTicketsRepository(fastify.db)
      const ticket = await tickets.findById(request.params.id)
      if (!ticket) {
        throw fastify.customErrors.notFound({ origin: 'helpDeskRelease' })
      }
      if (ticket.closedAt !== null) {
        throw fastify.customErrors.helpDeskTicketClosed({
          origin: 'helpDeskRelease',
        })
      }
      if (ticket.claimedByUserId !== userId) {
        throw fastify.customErrors.helpDeskNotClaimer({
          origin: 'helpDeskRelease',
        })
      }

      // The conditional update decides a race with a close or another release, so the checks above only name the
      // common cases.
      const isReleased = await tickets.release(ticket.id, userId)
      if (!isReleased) {
        const current = await tickets.findById(ticket.id)
        if (current !== null && current.closedAt !== null) {
          throw fastify.customErrors.helpDeskTicketClosed({
            origin: 'helpDeskRelease',
          })
        }
        throw fastify.customErrors.helpDeskNotClaimer({
          origin: 'helpDeskRelease',
        })
      }
    },
  )
}

export default routes
