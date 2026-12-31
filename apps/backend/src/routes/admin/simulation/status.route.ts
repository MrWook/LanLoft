import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { simulationStatusPayloadSchema } from '@repo/shared/src/api/admin/simulation/simulation.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/',
    {
      schema: {
        description: 'Show the state of the party simulation',
        tags: ['simulation'],
        response: { 200: simulationStatusPayloadSchema },
      },
      config: { isPermissionNeeded: true, name: 'simulationStatus' },
    },
    async () => {
      // answers instead of refusing, so the page can show that the setting is off
      const available = await fastify.partySimulation.isAvailable()
      return { available, ...fastify.partySimulation.status() }
    },
  )
}

export default routes
