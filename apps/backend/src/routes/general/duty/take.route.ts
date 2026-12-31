import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import {
  ADMIN_PERMISSION_GROUP_NAME,
  ORGA_PERMISSION_GROUP_NAME,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import DutyShiftsRepository, {
  isMissingShiftUser,
  type TakeResult,
} from '../../../db/repository/DutyShifts'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Take an offered or unassigned upcoming duty shift, which tells the previous holder and the orga',
    tags: ['duty'],
    params: dutyShiftParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/take',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyTake',
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'dutyTake')
      const repository = new DutyShiftsRepository(fastify.db)
      const shift = await repository.findById(request.params.id)
      if (!shift) {
        throw fastify.customErrors.notFound({ origin: 'dutyTake' })
      }

      // The conditional update decides who wins and names the holder it replaced, so the row read above only gives the
      // title. Its holder may have changed since, by an edit or another take.
      let taken: TakeResult
      try {
        taken = await repository.take(shift.id, userId, new Date())
      } catch (error) {
        // the taker was deleted after the request was authenticated
        if (isMissingShiftUser(error)) {
          throw fastify.customErrors.userNotFound({ origin: 'dutyTake' })
        }
        throw error
      }
      if (!taken) {
        throw fastify.customErrors.dutyShiftTaken({ origin: 'dutyTake' })
      }

      try {
        const users = new UsersRepository(fastify.db)
        const taker = await users.findById(userId)
        const name = taker?.nickname ?? taker?.username ?? ''
        const previousId = taken.previousUserId
        const previous = await (previousId === null
          ? null
          : users.findById(previousId))
        const orgaIds = await users.findActiveIdsByGroupNames([
          ADMIN_PERMISSION_GROUP_NAME,
          ORGA_PERMISSION_GROUP_NAME,
        ])
        const orgaRecipients = orgaIds.filter(
          (id) => id !== userId && id !== previousId,
        )

        if (previousId === null) {
          await fastify.notifier.notify(
            orgaRecipients,
            NotificationKey.DUTY_SHIFT_CLAIMED,
            { name, title: shift.title },
          )
          return
        }
        await fastify.notifier.notify(
          [previousId],
          NotificationKey.DUTY_SHIFT_TAKEN,
          { name, title: shift.title },
        )
        await fastify.notifier.notify(
          orgaRecipients,
          NotificationKey.DUTY_SHIFT_TAKEN_ORGA,
          {
            name,
            title: shift.title,
            previous: previous?.nickname ?? previous?.username ?? '',
          },
        )
      } catch (error) {
        request.log.error(
          { err: error, shiftId: shift.id },
          'Notifying about the taken duty shift failed',
        )
      }
    },
  )
}

export default routes
