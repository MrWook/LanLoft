import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { simulationStatusPayloadSchema } from '@repo/shared/src/api/admin/simulation/simulation.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post(
    '/stop',
    {
      schema: {
        description: 'Stop the party simulation',
        tags: ['simulation'],
        response: { 200: simulationStatusPayloadSchema },
      },
      config: { isPermissionNeeded: true, name: 'simulationStop' },
    },
    async () => {
      // the setting is read every time, so switching it off in the table takes effect at once
      const available = await fastify.partySimulation.isAvailable()
      if (!available) {
        throw fastify.customErrors.simulationUnavailable()
      }
      await fastify.partySimulation.stop()
      return { available, ...fastify.partySimulation.status() }
    },
  )
}

export default routes
