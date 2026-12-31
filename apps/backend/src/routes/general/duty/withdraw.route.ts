import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Take back the offer of an own upcoming duty shift',
    tags: ['duty'],
    params: dutyShiftParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/offer',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyWithdraw',
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'dutyWithdraw')
      const repository = new DutyShiftsRepository(fastify.db)
      const shift = await repository.findById(request.params.id)
      if (!shift) {
        throw fastify.customErrors.notFound({ origin: 'dutyWithdraw' })
      }

      const isWithdrawn = await repository.withdraw(
        shift.id,
        userId,
        new Date(),
      )
      if (!isWithdrawn) {
        throw fastify.customErrors.dutyShiftNotHeld({ origin: 'dutyWithdraw' })
      }
    },
  )
}

export default routes
