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

      // Only an opening of the sign-up tells the followers. The update leaves out the open sign-up, since the
      // connection counts a matched row that keeps its value (FOUND_ROWS): of two openings at once, a double click or
      // two orgas, only the one that changed the row notifies.
      const isOpening = request.body.status === TournamentStatus.REGISTRATION
      const from = isOpening
        ? NOT_STARTED.filter(
            (status) => status !== TournamentStatus.REGISTRATION,
          )
        : NOT_STARTED
      const changed = await tournamentRepository.setStatus(
        request.params.id,
        from,
        request.body.status,
      )
      if (changed) {
        if (isOpening) {
          const opened = await tournamentRepository.findById(request.params.id)
          if (opened) {
            await notifyOpened(
              tournamentRepository,
              opened,
              request.user?.userId,
            )
          }
        }
        return
      }

      // Nothing changes for a started tournament as well as for one that does not exist; opening an open sign-up
      // again is no error
      const tournament = await tournamentRepository.findById(request.params.id)
      if (!tournament) {
        throw fastify.customErrors.notFound({ origin: 'tournamentStatus' })
      }
      if (isOpening && tournament.status === TournamentStatus.REGISTRATION) {
        return
      }
      throw fastify.customErrors.tournamentNotOpen({
        origin: 'tournamentStatus',
      })
    },
  )
}

export default routes
