import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { simulationStatusPayloadSchema } from '@repo/shared/src/api/admin/simulation/simulation.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  // No liveUpdateTopics: the card polls the status while it is shown, since the counts change on every tick
  fastify.post(
    '/stop',
    {
      schema: {
        description: 'Stop the party simulation',
        tags: ['simulation'],
        response: {
          200: simulationStatusPayloadSchema,
          403: { $ref: 'HttpError' },
        },
      },
      // only a super user switches the simulation on or off, as it writes fake users and data into the party
      config: {
        isPermissionNeeded: true,
        isSuperOnly: true,
        name: 'simulationStop',
      },
    },
    async () => {
      // A stop goes through whatever the setting holds: switching it off during a start or between two ticks leaves
      // the runner writing until its next tick, and that must never lock the admin out of stopping it.
      await fastify.partySimulation.stop()
      const available = await fastify.partySimulation.isAvailable()
      return { available, ...fastify.partySimulation.status() }
    },
  )
}

export default routes
