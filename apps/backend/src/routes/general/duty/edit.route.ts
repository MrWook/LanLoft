import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import { editDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/editDutyShift.schema'
import DutyShiftsRepository, {
  isMissingShiftUser,
  type UpdateResult,
} from '../../../db/repository/DutyShifts'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import notifyEditedShift from './helper/notifyEditedShift'
import parseShift from './helper/parseShift'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change a shift of the orga duty rota',
    tags: ['duty'],
    params: dutyShiftParamsSchema,
    body: editDutyShiftBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyEdit',
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { id } = request.params
      const { userId } = requireRequestUser(fastify, request, 'dutyEdit')
      const fields = await parseShift(
        fastify,
        request.body,
        'dutyEdit',
        request.body.expectedUserId,
      )
      const repository = new DutyShiftsRepository(fastify.db)

      let result: UpdateResult
      try {
        result = await repository.update(
          id,
          fields,
          request.body.expectedUserId,
        )
      } catch (error) {
        if (isMissingShiftUser(error)) {
          throw fastify.customErrors.userNotFound({ origin: 'dutyEdit' })
        }
        throw error
      }
      switch (result.status) {
        case 'notFound':
          throw fastify.customErrors.notFound({ origin: 'dutyEdit' })
        case 'holderChanged':
          throw fastify.customErrors.dutyShiftHolderChanged({
            origin: 'dutyEdit',
          })
        case 'updated':
          await notifyEditedShift(
            fastify,
            request.log,
            result.previous,
            fields,
            userId,
          )
          return
        default: {
          const unhandled: never = result
          throw new Error(`Unhandled result ${JSON.stringify(unhandled)}`)
        }
      }
    },
  )
}

export default routes
