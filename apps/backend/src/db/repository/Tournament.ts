import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, count, eq, getColumns, inArray, ne } from 'drizzle-orm'
import tournamentsTable, {
  TournamentsTable,
  TournamentsTableNew,
} from '../schema/tournament/tournaments'
import tournamentTeamsTable from '../schema/tournament/tournamentTeams'
import gamesTable from '../schema/independent/games'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

export interface TournamentListRow extends TournamentsTable {
  // the ETI id of the tournament's game, which the playing list is keyed by
  gameEtiId: string | null
  teamCount: number
}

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
      .where(
        includeDrafts
          ? undefined
          : ne(tournamentsTable.status, TournamentStatus.DRAFT),
      )
      .groupBy(tournamentsTable.id, gamesTable.etiId)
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

  async create(entry: TournamentsTableNew): Promise<{ id: number }> {
    const [{ id }] = await this.db
      .insert(tournamentsTable)
      .values(entry)
      .$returningId()
    return { id }
  }

  // The tournament stays locked from reading it until the changes are stored, so two edits at the same time
  // can't overwrite each other. compute gets the current tournament and may throw to refuse the change, false
  // when the tournament does not exist.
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
        // Drizzle leaves the undefined values out and refuses to update with nothing to set
        if (Object.values(changes).some((value) => value !== undefined)) {
          await transaction
            .update(tournamentsTable)
            .set(changes)
            .where(eq(tournamentsTable.id, id))
            .execute()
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
