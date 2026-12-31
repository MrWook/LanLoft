import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  deleteProfileBodySchema,
  deleteProfilePayloadSchema,
} from '@repo/shared/src/api/profile/deleteProfile.schema'
import UsersRepository from '../../db/repository/Users'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'
import clearSessionCookie from '../authenticate/helper/clearSessionCookie'
import prepareHelpDeskImageRemoval from '../../services/helpDesk/prepareHelpDeskImageRemoval'
import prepareChatRemoval from '../../services/chat/prepareChatRemoval'

const ROUTE_NAME = 'profileDelete'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Delete the account of the logged in user',
    tags: ['Profile'],
    body: deleteProfileBodySchema,
    response: {
      200: deleteProfilePayloadSchema,
      400: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        // the plugin would write the row after the delete, with the real name the delete is meant to remove
        audit: false,
        // every try runs bcrypt against the current password, so it doesn't serve to guess it. Counted per user, as
        // the guess is against one account and the attendees may share an IP behind a proxy
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
          keyGenerator: (request) =>
            request.user
              ? `user-${request.user.userId.toString()}`
              : request.ip,
        },
        // the same rows go as with the delete of an admin, see admin/users/remove.route.ts
        liveUpdateTopics: [
          LiveUpdateTopic.GAME_SEARCH,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.SEATING,
          LiveUpdateTopic.POLLS,
          LiveUpdateTopic.ANNOUNCEMENTS,
          LiveUpdateTopic.ORDERS,
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.BOARD,
          LiveUpdateTopic.DUTY,
          LiveUpdateTopic.HELP_DESK,
          LiveUpdateTopic.FOOD_RUNS,
          LiveUpdateTopic.FEEDBACK,
        ],
      },
    },
    async (request, reply) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const usersRepository = new UsersRepository(fastify.db)
      const user = await usersRepository.findById(userId)
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }

      // the session alone doesn't do, as someone could use a computer left logged in at the party
      const isCurrentPassword = await bcrypt.compare(
        request.body.password,
        user.password,
      )
      if (!isCurrentPassword) {
        throw fastify.customErrors.currentPasswordInvalid({
          origin: ROUTE_NAME,
        })
      }

      // The chat goes in the transaction of the delete, so a refused delete leaves it
      const chat = await prepareChatRemoval(fastify, userId)
      const pictures = prepareHelpDeskImageRemoval(fastify, userId)
      const result = await usersRepository.remove(
        userId,
        undefined,
        async (executor) => {
          await chat.remove(executor)
          await pictures.remove(executor)
        },
      )
      if (result === 'removed') {
        chat.announce()
        await pictures.removeFiles()
        fastify.liveUpdates.closeUser(userId)
      }
      // the account went in a second tab between the check above and the remove
      if (result === 'notFound') {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }
      if (result === 'superUser') {
        throw fastify.customErrors.superUserDelete({ origin: ROUTE_NAME })
      }
      // the money on the balance would belong to nobody, so the orga pays it out first
      if (result === 'hasBalance') {
        throw fastify.customErrors.accountHasBalance({ origin: ROUTE_NAME })
      }
      // their lines in an open run or the cash they still owe a host would go with them
      if (result === 'hasFoodRunShare') {
        throw fastify.customErrors.accountHasFoodRunShare({
          origin: ROUTE_NAME,
        })
      }
      // the refund of an open order paid from the balance would belong to nobody
      if (result === 'hasChargedOrder') {
        throw fastify.customErrors.accountHasChargedOrder({
          origin: ROUTE_NAME,
        })
      }
      // the post would go while the borrower still holds the item
      if (result === 'hasLentPost') {
        throw fastify.customErrors.accountHasLentPost({ origin: ROUTE_NAME })
      }

      // the token would only be refused from now on, so the browser forgets it too
      clearSessionCookie(fastify, reply)
    },
  )
}

export default routes
