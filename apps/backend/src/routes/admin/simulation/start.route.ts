import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { simulationStatusPayloadSchema } from '@repo/shared/src/api/admin/simulation/simulation.schema'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  // No liveUpdateTopics: the card polls the status while it is shown, since the counts change on every tick
  fastify.post(
    '/start',
    {
      schema: {
        description: 'Start the party simulation',
        tags: ['simulation'],
        response: {
          200: simulationStatusPayloadSchema,
          403: { $ref: 'HttpError' },
          409: { $ref: 'HttpError' },
        },
      },
      // only a super user switches the simulation on or off, as it writes fake users and data into the party
      config: {
        isPermissionNeeded: true,
        isSuperOnly: true,
        name: 'simulationStart',
      },
    },
    async () => {
      // the setting is read every time, so switching it off in the table takes effect at once
      const available = await fastify.partySimulation.isAvailable()
      if (!available) {
        throw fastify.customErrors.simulationUnavailable()
      }
      await fastify.partySimulation.start()
      return { available, ...fastify.partySimulation.status() }
    },
  )
}

export default routes
