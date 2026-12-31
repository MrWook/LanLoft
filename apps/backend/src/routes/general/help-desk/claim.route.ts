import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  HelpDeskCategory,
  helpDeskTicketParamsSchema,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository, {
  isMissingTicketClaimer,
} from '../../../db/repository/HelpDeskTickets'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import { HELP_DESK_HANDLE_PERMISSION } from './helper/canHandleTickets'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Take care of a help desk ticket, which tells the asker',
    tags: ['help-desk'],
    params: helpDeskTicketParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/claim',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: HELP_DESK_HANDLE_PERMISSION,
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'helpDeskClaim')
      const tickets = new HelpDeskTicketsRepository(fastify.db)
      const ticket = await tickets.findById(request.params.id)
      if (!ticket) {
        throw fastify.customErrors.notFound({ origin: 'helpDeskClaim' })
      }
      if (ticket.closedAt !== null) {
        throw fastify.customErrors.helpDeskTicketClosed({
          origin: 'helpDeskClaim',
        })
      }

      // The conditional update decides a race, so the check of the row above only spares the common case.
      let isClaimed = false
      if (ticket.claimedByUserId === null) {
        try {
          isClaimed = await tickets.claim(ticket.id, userId, new Date())
        } catch (error) {
          // the claimer was deleted after the request was authenticated
          if (isMissingTicketClaimer(error)) {
            throw fastify.customErrors.userNotFound({ origin: 'helpDeskClaim' })
          }
          throw error
        }
      }
      if (!isClaimed) {
        throw fastify.customErrors.helpDeskTicketTaken({
          origin: 'helpDeskClaim',
        })
      }

      const claimer = await new UsersRepository(fastify.db).findById(userId)
      // Anyone can file a forgotten-password request with a name, so its account holder may not have asked: the message
      // says what was asked for their account instead of calling it their request.
      await fastify.notifier.notify(
        [ticket.userId],
        ticket.category === HelpDeskCategory.PASSWORD
          ? NotificationKey.HELP_DESK_PASSWORD_CLAIMED
          : NotificationKey.HELP_DESK_CLAIMED,
        { displayName: claimer?.nickname ?? claimer?.username ?? '' },
        userId,
      )
    },
  )
}

export default routes
