import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Free every seat of the active seating plan',
    tags: ['seating'],
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/clear',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingClear',
        liveUpdateTopics: [LiveUpdateTopic.SEATING],
      },
    },
    async () => {
      const seatingRepository = new SeatingRepository(fastify.db)

      await seatingRepository.clearSeats()
    },
  )
}

export default routes
