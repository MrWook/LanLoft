import { isDeepStrictEqual } from 'node:util'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  type EditTournamentBodySchema,
  editTournamentBodySchema,
  editTournamentParamsSchema,
  editTournamentPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/editTournament.schema'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import type { TournamentsTable } from '../../../db/schema/tournament/tournaments'
import prepareTournamentFields, {
  type TournamentFields,
} from './helper/prepareTournamentFields'
import rethrowTournamentError from './helper/rethrowTournamentError'

// What the matches and the standings of a started tournament are built on. It is compared by value and by what the
// settings resolve to, since the edit form sends the whole tournament again.
const isPlayRuleChanged = (
  current: TournamentsTable,
  fields: TournamentFields,
) =>
  current.mode !== fields.mode ||
  current.teamSize !== fields.teamSize ||
  current.minTeamSize !== fields.minTeamSize ||
  !isDeepStrictEqual(
    resolveTournamentSettings(current.mode, current.settings),
    resolveTournamentSettings(fields.mode, fields.settings),
  )

// Whether the stored tournament is no longer what the form was filled with. The details show the settings resolved, so
// they are compared resolved.
const isChangedSinceLoaded = (
  current: TournamentsTable,
  loaded: EditTournamentBodySchema['loaded'],
) =>
  current.name !== loaded.name ||
  current.gameName !== loaded.gameName ||
  current.mode !== loaded.mode ||
  current.startsAt.getTime() !== new Date(loaded.startsAt).getTime() ||
  current.teamSize !== loaded.teamSize ||
  current.minTeamSize !== loaded.minTeamSize ||
  current.maxTeams !== loaded.maxTeams ||
  current.description !== loaded.description ||
  current.rules !== loaded.rules ||
  !isDeepStrictEqual(
    resolveTournamentSettings(current.mode, current.settings),
    resolveTournamentSettings(loaded.mode, loaded.settings),
  )

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Edit a tournament, the mode, settings and team sizes of a started one stay as they are',
    tags: ['tournaments'],
    params: editTournamentParamsSchema,
    body: editTournamentBodySchema,
    response: {
      200: editTournamentPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentEdit',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)

      const fields = await prepareTournamentFields(
        fastify,
        request.body,
        'tournamentEdit',
      )

      let updated = false
      try {
        updated = await tournamentRepository.update(
          request.params.id,
          (current) => {
            if (isChangedSinceLoaded(current, request.body.loaded)) {
              throw fastify.customErrors.tournamentChanged({
                origin: 'tournamentEdit',
              })
            }

            const hasStarted =
              current.status === TournamentStatus.RUNNING ||
              current.status === TournamentStatus.DONE

            if (hasStarted && isPlayRuleChanged(current, fields)) {
              throw fastify.customErrors.tournamentSettingsLocked({
                origin: 'tournamentEdit',
              })
            }

            // The ics feed tells a calendar client by it that the start or the name changed
            return { ...fields, updatedAt: new Date() }
          },
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentEdit')
      }
      if (!updated) {
        throw fastify.customErrors.notFound({ origin: 'tournamentEdit' })
      }

      return { id: request.params.id }
    },
  )
}

export default routes
