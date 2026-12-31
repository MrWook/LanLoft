import type { FastifyBaseLogger } from 'fastify'
import { eq } from 'drizzle-orm'
import { WebhookEventKind } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import tournamentsTable from '../../db/schema/tournament/tournaments'
import tournamentTeamsTable from '../../db/schema/tournament/tournamentTeams'
import type WebhookDeliveriesRepository from '../../db/repository/WebhookDeliveries'
import type {
  AfterTournamentChange,
  Transaction,
} from '../../db/repository/TournamentMatches'
import type { TournamentState } from '../tournament/types'
import { toEngineTournament } from '../tournament/stateChanges'
import { computeStandings } from '../tournament/standings'
import type { WebhookEvent } from './formatPayload'

const PODIUM_PLACES = 3

interface TournamentFinishedWebhookDependencies {
  deliveries: Pick<WebhookDeliveriesRepository, 'enqueue'>
  // the user whose request makes the change, null when nobody is known; a simulated one enqueues nothing
  actorId: number | null
  // lets the sender take the deliveries, only once they are committed
  wake: () => void
  log: Pick<FastifyBaseLogger, 'warn'>
}

// The event of a tournament that was just finished. A tie (the two losers of the semi finals, a draw in a round robin)
// shares a place, so the top 3 can hold more than three teams, in the order of the standings.
const finishedEvent = async (
  transaction: Transaction,
  tournamentId: number,
  state: TournamentState,
): Promise<WebhookEvent | null> => {
  const tournaments = await transaction
    .select({
      name: tournamentsTable.name,
      gameName: tournamentsTable.gameName,
    })
    .from(tournamentsTable)
    .where(eq(tournamentsTable.id, tournamentId))
    .execute()
  const tournament = tournaments.at(0)
  if (tournament === undefined) {
    return null
  }
  const teams = await transaction
    .select({ id: tournamentTeamsTable.id, name: tournamentTeamsTable.name })
    .from(tournamentTeamsTable)
    .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
    .execute()
  const nameOf = new Map(teams.map((team) => [team.id, team.name]))
  const top = computeStandings(toEngineTournament(state)).flatMap((row) => {
    const teamName = nameOf.get(row.teamId)
    return row.place !== null &&
      row.place <= PODIUM_PLACES &&
      teamName !== undefined
      ? [{ place: row.place, teamName }]
      : []
  })

  return {
    kind: WebhookEventKind.TOURNAMENT_FINISHED,
    name: tournament.name,
    gameName: tournament.gameName,
    mode: state.mode,
    top,
  }
}

// The webhooks of one change of a tournament: its hook enqueues the final standings in the transaction of the change
// when the change finishes the tournament, and the caller wakes the sender once the change is committed. Every finish
// counts, so a tournament that is reopened by a correction and finished again is sent again.
class TournamentFinishedWebhook {
  // set by the hook, read once the change is committed
  private readonly enqueued = { isEnqueued: false }

  readonly afterChange: AfterTournamentChange = async ({
    transaction,
    tournamentId,
    statusBefore,
    statusAfter,
    state,
  }) => {
    if (
      statusBefore === TournamentStatus.DONE ||
      statusAfter !== TournamentStatus.DONE
    ) {
      return
    }
    // A savepoint, so a failed delivery is rolled back alone and never blocks the result
    try {
      const count = await transaction.transaction(async (savepoint) => {
        const event = await finishedEvent(savepoint, tournamentId, state)
        if (event === null) {
          return 0
        }
        return await this.dependencies.deliveries.enqueue(
          savepoint,
          event,
          this.dependencies.actorId,
        )
      })
      this.enqueued.isEnqueued = count > 0
    } catch (error) {
      this.dependencies.log.warn(
        { err: error, tournamentId },
        'The finished tournament could not be stored for the webhooks, they miss it',
      )
    }
  }

  constructor(
    private readonly dependencies: TournamentFinishedWebhookDependencies,
  ) {}

  wakeIfEnqueued(): void {
    if (this.enqueued.isEnqueued) {
      this.dependencies.wake()
    }
  }
}

export default TournamentFinishedWebhook
