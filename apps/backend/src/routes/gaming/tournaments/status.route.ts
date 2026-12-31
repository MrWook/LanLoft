import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  tournamentStatusBodySchema,
  tournamentStatusParamsSchema,
  tournamentStatusPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/tournamentStatus.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import { NotificationKey } from '../../../services/notifications/messages'
import notifyGameFollowers from '../../../services/notifications/notifyGameFollowers'

// A started tournament leaves these statuses through its start, reset and results only
const NOT_STARTED = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Open or close the sign-ups of a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentStatusParamsSchema,
    body: tournamentStatusBodySchema,
    response: {
      200: tournamentStatusPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  // The status is stored already, so a failing lookup only drops the notice. A tournament without a game has no
  // followers. The orga who opened it already knows, like the members.
  const notifyOpened = async (
    tournamentRepository: TournamentRepository,
    tournament: { id: number; name: string; gameName: string | null },
    actorId: number | undefined,
  ) => {
    const { gameName } = tournament
    if (gameName === null) {
      return
    }
    try {
      const memberUserIds = await tournamentRepository.findMemberUserIds(
        tournament.id,
      )
      await notifyGameFollowers(fastify, {
        gameName,
        key: NotificationKey.FOLLOWED_GAME_TOURNAMENT,
        params: {
          tournament: tournament.name,
          tournamentId: tournament.id,
          game: gameName,
        },
        excludeUserIds:
          actorId === undefined ? memberUserIds : [...memberUserIds, actorId],
      })
    } catch (error) {
      fastify.log.error({ err: error }, 'Notifying the game followers failed')
    }
  }

  fastify.put(
    '/:id/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentStatus',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)

      // Only an opening of the sign-up tells the followers, so opening it again changes nothing for them.
      const isOpening = request.body.status === TournamentStatus.REGISTRATION
      const before = isOpening
        ? await tournamentRepository.findById(request.params.id)
        : null

      const changed = await tournamentRepository.setStatus(
        request.params.id,
        NOT_STARTED,
        request.body.status,
      )
      if (changed) {
        if (before && before.status !== TournamentStatus.REGISTRATION) {
          await notifyOpened(tournamentRepository, before, request.user?.userId)
        }
        return
      }

      // Nothing changes for a started tournament as well as for one that does not exist
      const tournament = await tournamentRepository.findById(request.params.id)
      if (!tournament) {
        throw fastify.customErrors.notFound({ origin: 'tournamentStatus' })
      }
      throw fastify.customErrors.tournamentNotOpen({
        origin: 'tournamentStatus',
      })
    },
  )
}

export default routes
