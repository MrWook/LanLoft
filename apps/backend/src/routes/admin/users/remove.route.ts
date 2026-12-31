import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeUserParamsSchema,
  removeUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/removeUser.schema'
import UsersRepository from '../../../db/repository/Users'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'
import removeChatOfUser from '../../../services/chat/removeChatOfUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove user entry',
    tags: ['Users'],
    params: removeUserParamsSchema,
    response: {
      200: removeUserPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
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
      const usersRepository = new UsersRepository(fastify.db)
      // The chat goes before the user, whose delete would only clear the owner of their groups. So the checks that
      // the delete makes on the locked row that decide beforehand are made here too: the user's group, and a super
      // user, who is never removed. A refusal later on, e.g. a balance, leaves the user and their chat is gone
      // all the same, which is why the members of those conversations are told.
      const target = await usersRepository.findById(request.params.id)
      if (!target) {
        throw fastify.customErrors.notFound({ origin: 'usersDelete' })
      }
      await requireHeldGroup(
        fastify,
        request,
        target.permissionGroupId,
        'usersDelete',
      )
      const announceChat = target.isSuper
        ? null
        : await removeChatOfUser(fastify, target.id)

      // as on the edit, no one removes a user whose group holds more permissions than their own; checked on the locked
      // row, so a user moved into such a group meanwhile is not removed on the group they had before
      const result = await usersRepository.remove(
        request.params.id,
        async (user) => {
          await requireHeldGroup(
            fastify,
            request,
            user.permissionGroupId,
            'usersDelete',
          )
        },
      )
      announceChat?.(result === 'removed')
      if (result === 'removed') {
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
      // the post would go while the borrower still holds the item, so it is returned first
      if (result === 'hasLentPost') {
        throw fastify.customErrors.userHasLentPost({ origin: 'usersDelete' })
      }
    },
  )
}

export default routes
