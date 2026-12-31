import { isDeepStrictEqual } from 'node:util'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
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
            const hasStarted =
              current.status === TournamentStatus.RUNNING ||
              current.status === TournamentStatus.DONE

            if (hasStarted && isPlayRuleChanged(current, fields)) {
              throw fastify.customErrors.tournamentSettingsLocked({
                origin: 'tournamentEdit',
              })
            }

            return fields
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
