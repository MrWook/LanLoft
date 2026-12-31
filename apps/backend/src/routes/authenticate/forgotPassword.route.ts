import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { forgotPasswordBodySchema } from '@repo/shared/src/api/authenticate/forgotPassword.schema'
import HelpDeskTicketsRepository from '../../db/repository/HelpDeskTickets'
import SeatingRepository from '../../db/repository/Seating'
import UsersRepository from '../../db/repository/Users'
import isHelpDeskActive from '../../services/helpDesk/isHelpDeskActive'
import { NotificationKey } from '../../services/notifications/messages'
import findHelpDeskRecipients from '../general/help-desk/helper/findHelpDeskRecipients'

// Requests beyond this stay unstored, so that the open ones of someone without a login can't fill the duty's queue.
const MAX_OPEN_PASSWORD_REQUESTS = 20

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Ask the orga on duty for a new password, without being logged in',
    tags: ['authenticate'],
    body: forgotPasswordBodySchema,
    response: {
      202: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/forgot-password',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'forgotPassword',
        // Every request may ping the duty and is open to anyone, so the limit counts per IP.
        rateLimit: { max: 3, timeWindow: '15 minutes' },
        liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
      },
    },
    async (request, reply) => {
      const isActive = await isHelpDeskActive(fastify.db)
      if (!isActive) {
        throw fastify.customErrors.helpDeskOff({ origin: 'forgotPassword' })
      }

      const name = request.body.name.trim()
      const where = request.body.where.trim()
      const tickets = new HelpDeskTicketsRepository(fastify.db)

      // The answer is the same whether or not the name belongs to a user, and whether or not the request was stored, so
      // that it does not tell who has an account. Both cases run the same queries in the same order.
      const openCount = await tickets.countOpenPasswordRequests()
      if (openCount >= MAX_OPEN_PASSWORD_REQUESTS) {
        request.log.warn(
          { openCount },
          'A forgotten-password request was dropped, as the open ones are at the limit',
        )
        return reply.code(202).send(null)
      }

      // One match links the user; none or several leave the orga to find out who it is from the typed name and place.
      const matches = await new UsersRepository(fastify.db).findActiveByName(
        name,
      )
      const match = matches.length === 1 ? matches.at(0) : undefined
      const seats = new SeatingRepository(fastify.db)
      const seat =
        match === undefined ? null : await seats.findSeatLabelOf(match.id)

      await tickets.createPasswordRequest({
        claimedName: name,
        userId: match?.id ?? null,
        seatLabel: seat,
        text: where,
      })

      const recipients = await findHelpDeskRecipients(
        fastify.db,
        new Date(),
        null,
      )
      if (recipients.length > 0) {
        // The text is the place the asker gave, so without one the message ends after the name.
        await fastify.notifier.notify(
          recipients,
          where === ''
            ? NotificationKey.HELP_DESK_PASSWORD_REQUEST_NO_TEXT
            : NotificationKey.HELP_DESK_PASSWORD_REQUEST,
          { displayName: name, text: where },
        )
      }

      return reply.code(202).send(null)
    },
  )
}

export default routes
