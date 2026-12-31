import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  count,
  eq,
  getColumns,
  inArray,
  isNotNull,
  ne,
} from 'drizzle-orm'
import tournamentsTable, {
  TournamentsTable,
  TournamentsTableNew,
} from '../schema/tournament/tournaments'
import tournamentTeamsTable from '../schema/tournament/tournamentTeams'
import tournamentMatchTeamsTable from '../schema/tournament/tournamentMatchTeams'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'
import gamesTable from '../schema/independent/games'
import TournamentError from '../../services/tournament/TournamentError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import isMissingReference from '../isMissingReference'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// The teams that signed up must still fit: no fewer teams than have signed up, no smaller teams than the largest one
const refuseLimitsBelowSignUps = async (
  transaction: Transaction,
  id: number,
  { maxTeams, teamSize }: Partial<TournamentsTableNew>,
) => {
  if (typeof maxTeams === 'number') {
    const [{ teams }] = await transaction
      .select({ teams: count() })
      .from(tournamentTeamsTable)
      .where(eq(tournamentTeamsTable.tournamentId, id))
      .execute()
    if (teams > maxTeams) {
      throw new TournamentError(ErrorCodes.tournamentLimitBelowSignUps)
    }
  }

  if (typeof teamSize === 'number') {
    const teams = await transaction
      .select({ members: count() })
      .from(tournamentTeamMembersTable)
      .where(eq(tournamentTeamMembersTable.tournamentId, id))
      .groupBy(tournamentTeamMembersTable.teamId)
      .execute()
    if (teams.some(({ members }) => members > teamSize)) {
      throw new TournamentError(ErrorCodes.tournamentLimitBelowSignUps)
    }
  }
}

// The routes check the game unlocked, so a merge can delete it before the write, whose foreign key check then waits
// for the merge and fails once it commits. Such a write is refused as gameDoesNotExists.
const refuseMissingGame = (error: unknown): never => {
  if (isMissingReference(error, 'tournaments_gameName_games_name_fkey')) {
    throw new TournamentError(ErrorCodes.gameDoesNotExists)
  }
  throw error
}

export interface TournamentListRow extends TournamentsTable {
  // the ETI id of the tournament's game, which the playing list is keyed by
  gameEtiId: string | null
  teamCount: number
}

// A draft is not public yet; every other status shows on the tournaments page
export const isNotDraft = () =>
  ne(tournamentsTable.status, TournamentStatus.DRAFT)

// The fields of a tournament that the timetable and its ics feed show
export type TimetableTournamentRow = Pick<
  TournamentsTable,
  'id' | 'name' | 'startsAt' | 'status' | 'gameName' | 'updatedAt'
>

class TournamentRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Every tournament by start, the drafts only when asked for
  async findAll(includeDrafts: boolean): Promise<TournamentListRow[]> {
    return await this.db
      .select({
        ...getColumns(tournamentsTable),
        gameEtiId: gamesTable.etiId,
        teamCount: count(tournamentTeamsTable.id),
      })
      .from(tournamentsTable)
      .leftJoin(gamesTable, eq(gamesTable.name, tournamentsTable.gameName))
      .leftJoin(
        tournamentTeamsTable,
        eq(tournamentTeamsTable.tournamentId, tournamentsTable.id),
      )
      .where(includeDrafts ? undefined : isNotDraft())
      .groupBy(tournamentsTable.id, gamesTable.etiId)
      .orderBy(asc(tournamentsTable.startsAt), asc(tournamentsTable.id))
      .execute()
  }

  // The tournaments the timetable lists: every one but the drafts, a finished one included, so the timetable keeps
  // what took place
  async listForTimetable(): Promise<TimetableTournamentRow[]> {
    return await this.db
      .select({
        id: tournamentsTable.id,
        name: tournamentsTable.name,
        startsAt: tournamentsTable.startsAt,
        status: tournamentsTable.status,
        gameName: tournamentsTable.gameName,
        updatedAt: tournamentsTable.updatedAt,
      })
      .from(tournamentsTable)
      .where(isNotDraft())
      .orderBy(asc(tournamentsTable.startsAt), asc(tournamentsTable.id))
      .execute()
  }

  async findById(
    id: number,
  ): Promise<(TournamentsTable & { gameEtiId: string | null }) | null> {
    const result = await this.db
      .select({
        ...getColumns(tournamentsTable),
        gameEtiId: gamesTable.etiId,
      })
      .from(tournamentsTable)
      .leftJoin(gamesTable, eq(gamesTable.name, tournamentsTable.gameName))
      .where(eq(tournamentsTable.id, id))
      .execute()
    return result[0] ?? null
  }

  // The users in the teams of the matches, without the guests, who have no account to notify; each user once
  async findMatchUserIds(matchIds: number[]): Promise<number[]> {
    if (!matchIds.length) {
      return []
    }

    const members = await this.db
      .selectDistinct({ userId: tournamentTeamMembersTable.userId })
      .from(tournamentMatchTeamsTable)
      .innerJoin(
        tournamentTeamMembersTable,
        eq(tournamentTeamMembersTable.teamId, tournamentMatchTeamsTable.teamId),
      )
      .where(
        and(
          inArray(tournamentMatchTeamsTable.matchId, matchIds),
          isNotNull(tournamentTeamMembersTable.userId),
        ),
      )
      .execute()
    return members.flatMap(({ userId }) => (userId === null ? [] : [userId]))
  }

  // The users in any team of the tournament, without the guests, who have no account; each user once
  async findMemberUserIds(tournamentId: number): Promise<number[]> {
    const members = await this.db
      .selectDistinct({ userId: tournamentTeamMembersTable.userId })
      .from(tournamentTeamMembersTable)
      .where(
        and(
          eq(tournamentTeamMembersTable.tournamentId, tournamentId),
          isNotNull(tournamentTeamMembersTable.userId),
        ),
      )
      .execute()
    return members.flatMap(({ userId }) => (userId === null ? [] : [userId]))
  }

  async create(entry: TournamentsTableNew): Promise<{ id: number }> {
    let inserted: { id: number }[]
    try {
      inserted = await this.db
        .insert(tournamentsTable)
        .values(entry)
        .$returningId()
    } catch (error) {
      return refuseMissingGame(error)
    }
    const [{ id }] = inserted
    return { id }
  }

  // The tournament stays locked from reading it until the changes are stored, so two edits at the same time
  // can't overwrite each other, nor can a team sign up in between. compute gets the current tournament and may throw
  // to refuse the change, false when the tournament does not exist. A limit below the teams that signed up throws
  // tournamentLimitBelowSignUps.
  async update(
    id: number,
    compute: (current: TournamentsTable) => Partial<TournamentsTableNew>,
  ): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const result = await transaction
          .select()
          .from(tournamentsTable)
          .where(eq(tournamentsTable.id, id))
          .for('update')
          .execute()
        if (!result.length) {
          return false
        }

        const changes = compute(result[0])
        await refuseLimitsBelowSignUps(transaction, id, changes)
        // Drizzle leaves the undefined values out and refuses to update with nothing to set; Partial types its values
        // without the undefined a computed change may still hold
        const values: readonly unknown[] = Object.values(changes)
        if (values.some((value) => value !== undefined)) {
          try {
            await transaction
              .update(tournamentsTable)
              .set(changes)
              .where(eq(tournamentsTable.id, id))
              .execute()
          } catch (error) {
            refuseMissingGame(error)
          }
        }
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // True when the tournament was in one of the given statuses and is in the new one now
  async setStatus(
    id: number,
    from: TournamentStatus[],
    to: TournamentStatus,
  ): Promise<boolean> {
    const result = await this.db
      .update(tournamentsTable)
      .set({ status: to })
      .where(
        and(
          eq(tournamentsTable.id, id),
          inArray(tournamentsTable.status, from),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // The teams, members and matches go with it (onDelete cascade)
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(tournamentsTable)
      .where(eq(tournamentsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default TournamentRepository
