import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listAttendeesPayloadSchema } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import AttendeesRepository from '../../../db/repository/Attendees'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The active users with their handles, seat, games and tournaments',
    tags: ['attendees'],
    response: {
      200: listAttendeesPayloadSchema,
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'attendeesList' },
    },
    async () => {
      const attendees = await new AttendeesRepository(fastify.db).findAll()
      return { attendees }
    },
  )
}

export default routes
