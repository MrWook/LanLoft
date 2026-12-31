import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import { deleteDutySeriesPayloadSchema } from '@repo/shared/src/api/general/duty/dutySeries.schema'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'
import requireRequestUser from '../../../gaming/tournaments/helper/requireRequestUser'
import notifyRemovedShifts from '../helper/notifyRemovedShifts'

const ROUTE_NAME = 'dutySeriesRemove'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Delete the shifts of a series that have not started and keep the started ones; held shifts need confirmHeld, else they are answered and nothing is deleted',
    tags: ['duty'],
    params: dutyShiftParamsSchema,
    querystring: Type.Object({ confirmHeld: Type.Optional(Type.Boolean()) }),
    response: {
      200: deleteDutySeriesPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const result = await new DutyShiftsRepository(fastify.db).removeSeries(
        request.params.id,
        new Date(),
        request.query.confirmHeld ?? false,
      )

      switch (result.status) {
        case 'notFound':
          throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
        case 'confirmNeeded':
          return {
            status: 'confirmNeeded' as const,
            held: result.held.map((shift) => ({
              ...shift,
              start: shift.start.toISOString(),
            })),
          }
        case 'deleted':
          // After the commit, so nobody hears about a delete that rolled back
          await notifyRemovedShifts(
            fastify,
            request.log,
            result.removed,
            userId,
          )
          return {
            status: 'deleted' as const,
            deleted: result.removed.length,
            kept: result.kept,
          }
        default: {
          const unreachable: never = result
          throw new Error(`Unhandled result ${JSON.stringify(unreachable)}`)
        }
      }
    },
  )
}

export default routes
