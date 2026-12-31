import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createDutySeriesBodySchema,
  createDutySeriesPayloadSchema,
} from '@repo/shared/src/api/general/duty/dutySeries.schema'
import {
  buildSeriesShifts,
  DUTY_SERIES_MAX_SHIFTS,
} from '@repo/shared/src/api/general/duty/dutySeries'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../../db/repository/Settings'
import partyWindow from '../../../../services/orders/partyWindow'

const ROUTE_NAME = 'dutySeriesCreate'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Create a series of shifts of the orga duty rota, all unassigned, with the starts counted in the time zone of the party',
    tags: ['duty'],
    body: createDutySeriesBodySchema,
    response: {
      201: createDutySeriesPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request, reply) => {
      const settings = await new SettingsRepository(fastify.db).findAll()
      const valueOf = (name: string) =>
        settings.find((setting) => setting.name === name)?.value
      const timeZone = valueOf('timeZone') ?? DEFAULT_TIME_ZONE
      const window = partyWindow(
        valueOf('lanPartyStart'),
        valueOf('lanPartyEnd'),
        timeZone,
      )

      const note = request.body.note.trim()
      const series = {
        title: request.body.title.trim(),
        note: note === '' ? null : note,
        firstStart: new Date(request.body.firstStart),
        lastStart: new Date(request.body.lastStart),
        durationMinutes: request.body.durationMinutes,
        intervalMinutes: request.body.intervalMinutes,
      }
      const shifts = buildSeriesShifts(series, timeZone)
      const lastShift = shifts.at(-1)
      // The builder stops one past the maximum, an empty list means the last start lies before the first, and a party
      // without dates has no end to keep to.
      if (
        shifts.length > DUTY_SERIES_MAX_SHIFTS ||
        lastShift === undefined ||
        window === null ||
        lastShift.end.getTime() > window.end.getTime()
      ) {
        throw fastify.customErrors.dutySeriesInvalid({ origin: ROUTE_NAME })
      }

      const seriesId = await new DutyShiftsRepository(fastify.db).createSeries(
        series,
        shifts,
      )
      return await reply.code(201).send({ seriesId, count: shifts.length })
    },
  )
}

export default routes
