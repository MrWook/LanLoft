import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createDutyShiftBodySchema,
  createDutyShiftPayloadSchema,
} from '@repo/shared/src/api/general/duty/createDutyShift.schema'
import DutyShiftsRepository, {
  isMissingShiftUser,
} from '../../../db/repository/DutyShifts'
import parseShift from './helper/parseShift'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Plan a shift of the orga duty rota',
    tags: ['duty'],
    body: createDutyShiftBodySchema,
    response: {
      200: createDutyShiftPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyCreate',
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const fields = await parseShift(fastify, request.body, 'dutyCreate')
      try {
        const id = await new DutyShiftsRepository(fastify.db).create(fields)
        return { id }
      } catch (error) {
        if (isMissingShiftUser(error)) {
          throw fastify.customErrors.userNotFound({ origin: 'dutyCreate' })
        }
        throw error
      }
    },
  )
}

export default routes
