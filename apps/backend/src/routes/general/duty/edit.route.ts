import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import { editDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/editDutyShift.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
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

      if (!(await repository.findById(id))) {
        throw fastify.customErrors.notFound({ origin: 'dutyEdit' })
      }
      await repository.update(id, fields)
    },
  )
}

export default routes
