import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ownDutyAvailabilityTypebox } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'
import DutyAvailabilityRepository from '../../../../db/repository/DutyAvailability'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../../db/repository/Settings'
import partyWindow from '../../../../services/orders/partyWindow'
import requireRequestUser from '../../../gaming/tournaments/helper/requireRequestUser'
import areRangesValid from './helper/validateRanges'

const ROUTE_NAME = 'dutyAvailabilityEdit'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Save the own availability for the duty rota as a whole: the ranges replace the saved ones, an empty list clears them',
    tags: ['duty'],
    body: ownDutyAvailabilityTypebox,
    response: {
      200: ownDutyAvailabilityTypebox,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const settings = await new SettingsRepository(fastify.db).findAll()
      const valueOf = (name: string) =>
        settings.find((setting) => setting.name === name)?.value
      const timeZone = valueOf('timeZone') ?? DEFAULT_TIME_ZONE
      const window = partyWindow(
        valueOf('lanPartyStart'),
        valueOf('lanPartyEnd'),
        timeZone,
      )
      if (!areRangesValid(request.body.ranges, window, timeZone)) {
        throw fastify.customErrors.dutyAvailabilityInvalid({
          origin: ROUTE_NAME,
        })
      }

      // The form sends an empty note for a range without one
      const ranges = request.body.ranges.map((range) => {
        const note = range.note?.trim() ?? ''
        return {
          start: range.start,
          end: range.end,
          note: note === '' ? null : note,
        }
      })
      const preferences = request.body.preferences.trim()
      const repository = new DutyAvailabilityRepository(fastify.db)
      await repository.replace(userId, ranges, preferences)
      return await repository.findOwn(userId)
    },
  )
}

export default routes
