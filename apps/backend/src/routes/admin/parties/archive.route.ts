import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  archivePartyBodySchema,
  archivePartyPayloadSchema,
} from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import archiveParty from '../../../services/parties/archiveParty'
import { removeHelpDeskImages } from '../../../services/helpDesk/helpDeskImages'
import PartyArchiveError from '../../../services/parties/PartyArchiveError'
import {
  findPartyTextImagePaths,
  removeUnusedMarkupImages,
} from '../../../services/markup/markupImages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Archive the running party with its recap, empty its tables and set up the next one',
    tags: ['parties'],
    body: archivePartyBodySchema,
    response: {
      200: archivePartyPayloadSchema,
      // The route answers 400 for an end before the start (a party of one day starts and ends on the same day), a party
      // archived within the last minute and open money without the consent.
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/archive',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'partiesArchive',
        // These are every page that shows a table the wipe empties, the users whose paid and checked-in state it clears
        // and the settings of the next party; the hook publishes them once, after the commit.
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
          LiveUpdateTopic.HELP_DESK,
          LiveUpdateTopic.FOOD_RUNS,
          LiveUpdateTopic.GAME_SERVERS,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.SETTINGS,
          LiveUpdateTopic.SPONSORS,
          LiveUpdateTopic.DOWNLOADS,
          LiveUpdateTopic.SCREEN_PANELS,
        ],
      },
    },
    async (request) => {
      // Both are yyyy-MM-dd (the schema's date format), whose fixed-width digits from year to day compare as text the
      // way they compare as days, so no date parsing is needed.
      if (request.body.start > request.body.end) {
        throw fastify.customErrors.paramsInvalid({ origin: 'partiesArchive' })
      }

      // A tick of the simulation during the wipe would write rows after it, and the loop would go on with the deleted
      // users afterwards, so it stops before the wipe; it does not start again by itself. It stops only once the
      // archive passed its refusals, so a refused archive leaves it running, and the archive suspends it, so no start
      // builds on the deleted users before the commit.
      // A tick of the lan-server sync that read the cutoff before the wipe would copy the wiped players and sessions
      // back after it, so the archive runs while the sync is paused.
      // A retried transaction would call the callback again, so each run starts with an empty list.
      let imagePaths: readonly string[] = []
      // The images pasted into the texts the wipe empties (the feedback, the panels, the tournaments) are read before
      // it; one pasted into a text saved after this read stays behind as an orphan.
      const textImagePaths = await findPartyTextImagePaths(fastify.db)
      const run = () =>
        fastify.partySimulation.suspend((stopSimulation) =>
          archiveParty(fastify.db, request.body, stopSimulation, (paths) => {
            imagePaths = paths
          }),
        )
      try {
        const result = fastify.lanServerSync
          ? await fastify.lanServerSync.pause(run)
          : await run()
        // The pictures of the help requests and the images of the screen's panels went with the rows, so their files
        // go once the commit holds.
        await removeHelpDeskImages(fastify, imagePaths)
        await removeUnusedMarkupImages(fastify, textImagePaths)
        // The wipe ended every do not disturb in the column, so the copy for the presence follows.
        fastify.liveUpdates.clearDoNotDisturb()
        // The wipe changed every conversation, which no topic stands for. The event goes out once the transaction
        // committed, so a client that reloads at once reads the empty chat.
        fastify.liveUpdates.sendToHolders('chatList', {
          kind: 'party.archived',
        })
        return result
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
