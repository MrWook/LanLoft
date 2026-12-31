import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  archivePartyBodySchema,
  archivePartyPayloadSchema,
} from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import archiveParty from '../../../services/parties/archiveParty'
import PartyArchiveError from '../../../services/parties/PartyArchiveError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Archive the running party with its recap, empty its tables and set up the next one',
    tags: ['parties'],
    body: archivePartyBodySchema,
    response: {
      200: archivePartyPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/archive',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'partiesArchive',
        // every page that shows a table the wipe empties, the users whose paid and checked-in state it clears and the
        // settings of the next party; the hook publishes them once, after the commit
        liveUpdateTopics: [
          LiveUpdateTopic.PLAYING,
          LiveUpdateTopic.ORDERS,
          LiveUpdateTopic.SEATING,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ANNOUNCEMENTS,
          LiveUpdateTopic.POLLS,
          LiveUpdateTopic.GAME_SEARCH,
          LiveUpdateTopic.TIMETABLE,
          LiveUpdateTopic.FEEDBACK,
          LiveUpdateTopic.BOARD,
          LiveUpdateTopic.DUTY,
          LiveUpdateTopic.GAME_SERVERS,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.SETTINGS,
        ],
      },
    },
    async (request) => {
      // Both are yyyy-MM-dd, which compare as text the way they compare as days
      if (request.body.start >= request.body.end) {
        throw fastify.customErrors.paramsInvalid({ origin: 'partiesArchive' })
      }

      try {
        return { id: await archiveParty(fastify.db, request.body) }
      } catch (error) {
        if (error instanceof PartyArchiveError) {
          throw fastify.customErrors[error.code]({ origin: 'partiesArchive' })
        }
        throw error
      }
    },
  )
}

export default routes
