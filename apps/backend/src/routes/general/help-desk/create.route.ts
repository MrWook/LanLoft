import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { HELP_DESK_MAX_OPEN_PER_USER } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import {
  createHelpDeskTicketBodySchema,
  createHelpDeskTicketPayloadSchema,
} from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import SeatingRepository from '../../../db/repository/Seating'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import findHelpDeskRecipients from './helper/findHelpDeskRecipients'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Ask the orga on duty for help, which sends them a notification',
    tags: ['help-desk'],
    body: createHelpDeskTicketBodySchema,
    response: {
      200: createHelpDeskTicketPayloadSchema,
      400: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'helpDeskCreate',
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
        // Every ticket pings the duty, and closing one frees a slot of the open limit, so open and close cycles would
        // flood their phones. The authentication hook runs before the one of the limit, so the user is known here.
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            `help-desk-${request.user?.userId.toString() ?? request.ip}`,
        },
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'helpDeskCreate')
      const tickets = new HelpDeskTicketsRepository(fastify.db)

      // Two requests at once can both pass this check. That is acceptable, since the limit only guards against spam.
      const openCount = await tickets.countUnclosedByUser(userId)
      if (openCount >= HELP_DESK_MAX_OPEN_PER_USER) {
        throw fastify.customErrors.helpDeskTooManyOpen({
          origin: 'helpDeskCreate',
        })
      }

      const text = request.body.text.trim()
      const seat = await new SeatingRepository(fastify.db).findSeatLabelOf(
        userId,
      )
      const now = new Date()
      const id = await tickets.create({
        userId,
        category: request.body.category,
        text,
        seatLabel: seat,
        createdAt: now,
      })

      const asker = await new UsersRepository(fastify.db).findById(userId)
      const recipients = await findHelpDeskRecipients(fastify.db, now, userId)
      const displayName = asker?.nickname ?? asker?.username ?? ''
      if (recipients.length > 0) {
        await fastify.notifier.notify(
          recipients,
          seat === null
            ? NotificationKey.HELP_DESK_REQUEST_NO_SEAT
            : NotificationKey.HELP_DESK_REQUEST,
          { displayName, seat: seat ?? '', text },
          userId,
        )
      }

      return { id }
    },
  )
}

export default routes
