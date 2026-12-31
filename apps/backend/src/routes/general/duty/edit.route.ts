import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import { editDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/editDutyShift.schema'
import DutyShiftsRepository, {
  isMissingShiftUser,
} from '../../../db/repository/DutyShifts'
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
      const fields = await parseShift(fastify, request.body, 'dutyEdit')
      const repository = new DutyShiftsRepository(fastify.db)

      let updated: boolean
      try {
        updated = await repository.update(id, fields)
      } catch (error) {
        if (isMissingShiftUser(error)) {
          throw fastify.customErrors.userNotFound({ origin: 'dutyEdit' })
        }
        throw error
      }
      // the connection counts the matched rows, so a save without a change still finds the shift
      if (!updated) {
        throw fastify.customErrors.notFound({ origin: 'dutyEdit' })
      }
    },
  )
}

export default routes
