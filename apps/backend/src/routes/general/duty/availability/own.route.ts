import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { ownDutyAvailabilityTypebox } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'
import DutyAvailabilityRepository from '../../../../db/repository/DutyAvailability'
import requireRequestUser from '../../../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'dutyAvailabilityOwn'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The own availability for the duty rota: the ranges and the text of preferences',
    tags: ['duty'],
    response: {
      200: ownDutyAvailabilityTypebox,
    },
  }
  fastify.get(
    '',
    {
      schema,
      // Whoever sees the rota can see the own entry; saving it takes dutyAvailabilityEdit
      config: { isPermissionNeeded: true, name: 'dutyList' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      return await new DutyAvailabilityRepository(fastify.db).findOwn(userId)
    },
  )
}

export default routes
