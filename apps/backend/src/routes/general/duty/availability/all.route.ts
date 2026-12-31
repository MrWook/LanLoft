import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { allDutyAvailabilityTypebox } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'
import DutyAvailabilityRepository from '../../../../db/repository/DutyAvailability'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The availability of every helper of the duty rota who entered a range or a text, sorted by name',
    tags: ['duty'],
    response: {
      200: allDutyAvailabilityTypebox,
    },
  }
  fastify.get(
    '/all',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'dutyList' },
    },
    async () => await new DutyAvailabilityRepository(fastify.db).findAll(),
  )
}

export default routes
