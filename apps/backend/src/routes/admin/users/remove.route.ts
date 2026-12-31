import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeUserParamsSchema,
  removeUserPayloadSchema,
  removeUserQuerySchema,
} from '@repo/shared/src/api/admin/users/removeUser.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'
import prepareHelpDeskImageRemoval from '../../../services/helpDesk/prepareHelpDeskImageRemoval'
import prepareChatRemoval from '../../../services/chat/prepareChatRemoval'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove user entry',
    tags: ['Users'],
    params: removeUserParamsSchema,
    querystring: removeUserQuerySchema,
    response: {
      200: removeUserPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'usersDelete',
        // what refers to the user is deleted with them: their game searches and memberships, tournament team
        // memberships, seat, poll votes, their card and their place among the recipients of targeted announcements;
        // their orders and balance transactions stay, without a user, and so do their duty shifts; their board posts go, and the loans they hold are returned; their attendee audit rows and their feedback stay, anonymised; a lent post or an open food run share refuses the delete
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
    async (request) => {
      const chat = await prepareChatRemoval(fastify, request.params.id)
      const pictures = prepareHelpDeskImageRemoval(fastify, request.params.id)
      // as on the edit, no one removes a user whose group holds more permissions than their own; checked on the locked
      // row, so a user moved into such a group meanwhile is not removed on the group they had before. The chat goes
      // in the transaction of the delete, so a refusal leaves it; the files of the help desk pictures go after the commit.
      const result = await new UsersRepository(fastify.db).remove(
        request.params.id,
        async (user) => {
          // A rejection checks the status on the locked row, so an approval committed meanwhile keeps the account
          if (
            request.query.pendingOnly === true &&
            user.status !== UserStatus.REGISTERED
          ) {
            throw fastify.customErrors.userNotPending({
              origin: 'usersDelete',
            })
          }
          await requireHeldGroup(
            fastify,
            request,
            user.permissionGroupId,
            'usersDelete',
          )
        },
        async (executor) => {
          await chat.remove(executor)
          await pictures.remove(executor)
        },
      )
      if (result === 'removed') {
        chat.announce()
        await pictures.removeFiles()
        fastify.liveUpdates.closeUser(request.params.id)
      }
      if (result === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'usersDelete' })
      }
      if (result === 'superUser') {
        throw fastify.customErrors.superUserDelete({
          origin: 'usersDelete',
        })
      }
      // the money on the balance would belong to nobody, so it is paid out first
      if (result === 'hasBalance') {
        throw fastify.customErrors.userHasBalance({ origin: 'usersDelete' })
      }
      // their lines in an open run or the cash they still owe a host would go with them, so the run is settled first
      if (result === 'hasFoodRunShare') {
        throw fastify.customErrors.userHasFoodRunShare({
          origin: 'usersDelete',
        })
      }
      // the refund of an open order paid from the balance would belong to nobody, so the order is closed first
      if (result === 'hasChargedOrder') {
        throw fastify.customErrors.userHasChargedOrder({
          origin: 'usersDelete',
        })
      }
      // the post would go while the borrower still holds the item, so it is returned first
      if (result === 'hasLentPost') {
        throw fastify.customErrors.userHasLentPost({ origin: 'usersDelete' })
      }
    },
  )
}

export default routes
