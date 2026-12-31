import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { helpDeskTicketParamsSchema } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import { HELP_DESK_HANDLE_PERMISSION } from './helper/canHandleTickets'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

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
        // The permission of the claim, so whoever may claim may also hand any claim back, like any handler may close a
        // ticket, e.g. one held by an orga who went home.
        name: HELP_DESK_HANDLE_PERMISSION,
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'helpDeskRelease')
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
      const claimerId = ticket.claimedByUserId
      if (claimerId === null) {
        throw fastify.customErrors.helpDeskNotClaimed({
          origin: 'helpDeskRelease',
        })
      }

      // The conditional update on the claimer read above decides a race with a close, a release or a new claim, so the
      // checks above only name the common cases.
      const isReleased = await tickets.release(ticket.id, claimerId, new Date())
      if (!isReleased) {
        const current = await tickets.findById(ticket.id)
        if (current !== null && current.closedAt !== null) {
          throw fastify.customErrors.helpDeskTicketClosed({
            origin: 'helpDeskRelease',
          })
        }
        throw fastify.customErrors.helpDeskNotClaimed({
          origin: 'helpDeskRelease',
        })
      }

      if (claimerId !== userId) {
        const releaser = await new UsersRepository(fastify.db).findById(userId)
        await fastify.notifier.notify(
          [claimerId],
          NotificationKey.HELP_DESK_HANDED_BACK,
          { displayName: releaser?.nickname ?? releaser?.username ?? '' },
          userId,
        )
      }
    },
  )
}

export default routes
