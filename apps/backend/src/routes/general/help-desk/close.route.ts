import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  HelpDeskCategory,
  helpDeskCloseBodySchema,
  helpDeskTicketParamsSchema,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import { auditRequest } from '../../../services/auditLog/auditContext'
import canHandleTickets from './helper/canHandleTickets'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

// A push is a line, the ticket keeps the whole answer.
const NOTIFICATION_ANSWER_MAX_LENGTH = 200
const cutForNotification = (answer: string): string =>
  answer.length > NOTIFICATION_ANSWER_MAX_LENGTH
    ? `${answer.slice(0, NOTIFICATION_ANSWER_MAX_LENGTH - 1)}…`
    : answer

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Close a help desk ticket. The asker withdraws it, the orga on duty finishes it',
    tags: ['help-desk'],
    params: helpDeskTicketParamsSchema,
    body: helpDeskCloseBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/close',
    {
      schema,
      // An older client posts without a body, which the schema would refuse.
      preValidation: async (request) => {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- the body is undefined without one, though its type says otherwise
        request.body ??= {}
      },
      config: {
        isPermissionNeeded: true,
        name: 'helpDeskClose',
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'helpDeskClose')
      const tickets = new HelpDeskTicketsRepository(fastify.db)
      const ticket = await tickets.findById(request.params.id)
      if (!ticket) {
        throw fastify.customErrors.notFound({ origin: 'helpDeskClose' })
      }

      const isAsker = ticket.userId === userId
      if (!isAsker) {
        const isHandler = await canHandleTickets(fastify.db, request.user)
        if (!isHandler) {
          throw fastify.customErrors.accessDenied({ origin: 'helpDeskClose' })
        }
        // Every group holds helpDeskClose so an asker can withdraw, which would file the duty's close as an attendee's
        auditRequest(request, { targetId: ticket.id, scope: 'staff' })
      }

      // The close locks the ticket, which settles two closes at once, so only one of them notifies, and reads the
      // claimer of that moment, since the ticket may have been claimed or released since the read above.
      // Only the duty's close carries an answer, a withdrawal ignores a sent one.
      const answer = isAsker ? null : (request.body.answer ?? null)
      const closed =
        ticket.closedAt === null
          ? await tickets.close(ticket.id, new Date(), answer)
          : null
      if (!closed) {
        throw fastify.customErrors.helpDeskTicketClosed({
          origin: 'helpDeskClose',
        })
      }

      if (isAsker) {
        if (closed.claimedByUserId !== null) {
          const asker = await new UsersRepository(fastify.db).findById(userId)
          await fastify.notifier.notify(
            [closed.claimedByUserId],
            NotificationKey.HELP_DESK_WITHDRAWN,
            { displayName: asker?.nickname ?? asker?.username ?? '' },
            userId,
          )
        }
        return
      }

      // The account holder of a forgotten-password request may not have asked, so the answer, which is meant for whoever
      // asked, stays out of their message. The reset closes the ticket through its own route and sends nothing.
      if (ticket.category === HelpDeskCategory.PASSWORD) {
        await fastify.notifier.notify(
          [ticket.userId],
          NotificationKey.HELP_DESK_PASSWORD_CLOSED,
          {},
          userId,
        )
        return
      }
      await fastify.notifier.notify(
        [ticket.userId],
        answer === null
          ? NotificationKey.HELP_DESK_CLOSED
          : NotificationKey.HELP_DESK_CLOSED_ANSWER,
        answer === null ? {} : { answer: cutForNotification(answer) },
        userId,
      )
    },
  )
}

export default routes
