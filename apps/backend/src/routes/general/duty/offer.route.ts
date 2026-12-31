import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../db/repository/Settings'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import shiftParams from './helper/shiftParams'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Offer an own upcoming duty shift for another to take, which sends everybody a notification',
    tags: ['duty'],
    params: dutyShiftParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/offer',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyOffer',
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'dutyOffer')
      const repository = new DutyShiftsRepository(fastify.db)
      const shift = await repository.findById(request.params.id)
      if (!shift) {
        throw fastify.customErrors.notFound({ origin: 'dutyOffer' })
      }

      // The conditional update decides a race with a take or an edit, so the row read above only gives the old state.
      const result = await repository.offer(shift.id, userId, new Date())
      if (result === 'notHeld') {
        throw fastify.customErrors.dutyShiftNotHeld({ origin: 'dutyOffer' })
      }
      // The database tells a fresh offer from a repeated one, which is no news.
      if (result === 'alreadyOffered') {
        return
      }

      try {
        const timeZone =
          (await new SettingsRepository(fastify.db).findValue('timeZone')) ??
          DEFAULT_TIME_ZONE
        const users = await new UsersRepository(fastify.db).findByStatus(
          UserStatus.ACTIVE,
        )
        await fastify.notifier.notify(
          users.map((user) => user.id),
          NotificationKey.DUTY_SHIFT_OFFERED,
          shiftParams(shift, timeZone),
          userId,
        )
      } catch (error) {
        request.log.error(
          { err: error, shiftId: shift.id },
          'Notifying about the offered duty shift failed',
        )
      }
    },
  )
}

export default routes
