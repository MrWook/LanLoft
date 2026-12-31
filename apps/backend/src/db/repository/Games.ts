import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import gamesTable, {
  GamesTable,
  GamesTableNew,
} from '../schema/independent/games'
import tournamentsTable from '../schema/tournament/tournaments'
import gameSearchTable from '../schema/gameSearch'
import gameFollowsTable from '../schema/gameFollows'
import downloadsTable from '../schema/independent/downloads'
import tournamentTemplatesTable from '../schema/tournament/tournamentTemplates'
import { scheduledAnnouncementTargetsTable } from '../schema/scheduledAnnouncements'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// The id is the database's to assign
type GamesWrite = Omit<GamesTableNew, 'id'>

export type GamesMergeResult =
  | { merged: Pick<GamesTable, 'gamedigId' | 'etiId'> }
  | 'missing'
  | 'notMergeable'

const hasOnlyGamedigId = (game: GamesTable) =>
  Boolean(game.gamedigId) && !game.etiId

const hasOnlyEtiId = (game: GamesTable) =>
  !game.gamedigId && Boolean(game.etiId)

// Two games can be merged when one only has a gamedig id and the other only an eti id
const canMerge = (target: GamesTable, source: GamesTable) =>
  (hasOnlyGamedigId(target) && hasOnlyEtiId(source)) ||
  (hasOnlyEtiId(target) && hasOnlyGamedigId(source))

const findLockedByName = async (transaction: Transaction, name: string) => {
  const games = await transaction
    .select()
    .from(gamesTable)
    .where(eq(gamesTable.name, name))
    .execute()
  return games.at(0)
}

class GamesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<GamesTable[]> {
    const result = await this.db
      .select({
        name: gamesTable.name,
        gamedigId: gamesTable.gamedigId,
        etiId: gamesTable.etiId,
      })
      .from(gamesTable)
      .execute()
    return result
  }

  async findByName(name: string): Promise<GamesTable | null> {
    const result = await this.db
      .select({
        name: gamesTable.name,
        gamedigId: gamesTable.gamedigId,
        etiId: gamesTable.etiId,
      })
      .from(gamesTable)
      .where(eq(gamesTable.name, name))
      .execute()
    return result.length ? result[0] : null
  }

  async add(data: GamesWrite): Promise<GamesTable> {
    const result = await this.db.insert(gamesTable).values(data).execute()

    return {
      ...result[0],
      ...data,
    } as GamesTable
  }

  async update(name: string, data: Partial<GamesWrite>): Promise<void> {
    await this.db
      .update(gamesTable)
      .set(data)
      .where(eq(gamesTable.name, name))
      .execute()
  }

  async remove(name: string): Promise<boolean> {
    const result = await this.db
      .delete(gamesTable)
      .where(eq(gamesTable.name, name))
      .execute()
    return result[0].affectedRows > 0
  }

  async addMany(data: GamesWrite[]): Promise<void> {
    if (data.length === 0) return
    await this.db.insert(gamesTable).values(data).execute()
  }

  // Moves the merged ids, the tournaments, the tournament templates, the
  // downloads, the game searches, the follows and the announcement targets onto
  // the target (every table that references games.name or games.id needs a
  // line here, or the delete drops its rows or leaves them pointing at nothing)
  // and removes the source in one transaction, so a failure cannot leave both
  // games with the same ids, the removal cannot take the game off its
  // tournaments and cannot delete its searches. Both games are locked in the
  // order of their names and checked under the lock, so two merges of one
  // source at once can't give its ETI id to two games, and a game deleted in
  // between is refused instead of failing a foreign key.
  async merge(
    targetName: string,
    sourceName: string,
  ): Promise<GamesMergeResult> {
    return await this.db.transaction(async (transaction) => {
      await transaction
        .select({ name: gamesTable.name })
        .from(gamesTable)
        .where(inArray(gamesTable.name, [targetName, sourceName]))
        .orderBy(asc(gamesTable.name))
        .for('update')
        .execute()
      // read one by one, since the collation can make two spellings the same game
      const targetGame = await findLockedByName(transaction, targetName)
      const sourceGame = await findLockedByName(transaction, sourceName)
      if (!targetGame || !sourceGame) {
        return 'missing'
      }
      if (!canMerge(targetGame, sourceGame)) {
        return 'notMergeable'
      }

      // An empty id counts as none, as in canMerge, so the source's id takes its place
      const idOrNull = (id: string | null) => (id === '' ? null : id)
      const merged = {
        gamedigId:
          idOrNull(targetGame.gamedigId) ?? idOrNull(sourceGame.gamedigId),
        etiId: idOrNull(targetGame.etiId) ?? idOrNull(sourceGame.etiId),
      }
      await transaction
        .update(gamesTable)
        .set(merged)
        .where(eq(gamesTable.name, targetName))
        .execute()
      await transaction
        .update(tournamentsTable)
        .set({ gameName: targetName })
        .where(eq(tournamentsTable.gameName, sourceName))
        .execute()
      await transaction
        .update(tournamentTemplatesTable)
        .set({ gameName: targetName })
        .where(eq(tournamentTemplatesTable.gameName, sourceName))
        .execute()
      await transaction
        .update(downloadsTable)
        .set({ gameName: targetName })
        .where(eq(downloadsTable.gameName, sourceName))
        .execute()
      await transaction
        .update(gameSearchTable)
        .set({ gameName: targetName })
        .where(eq(gameSearchTable.gameName, sourceName))
        .execute()
      // A user who follows both games keeps the follow of the target, so the
      // copy ignores the duplicate key and the cascade removes the source rows.
      await transaction.execute(
        sql`INSERT IGNORE INTO ${gameFollowsTable} (userId, gameName, createdAt)
          SELECT userId, ${targetName}, createdAt FROM ${gameFollowsTable}
          WHERE gameName = ${sourceName}`,
      )
      // An announcement that targets both games keeps the target of the target
      // game, so the copy ignores the duplicate key and the delete removes the
      // source's rows (no foreign key points at games.id).
      await transaction.execute(
        sql`UPDATE IGNORE ${scheduledAnnouncementTargetsTable}
          SET targetId = ${targetGame.id}
          WHERE kind = ${AnnouncementTargetKind.GAME} AND targetId = ${sourceGame.id}`,
      )
      await transaction
        .delete(scheduledAnnouncementTargetsTable)
        .where(
          and(
            eq(
              scheduledAnnouncementTargetsTable.kind,
              AnnouncementTargetKind.GAME,
            ),
            eq(scheduledAnnouncementTargetsTable.targetId, sourceGame.id),
          ),
        )
        .execute()
      await transaction
        .delete(gamesTable)
        .where(eq(gamesTable.name, sourceName))
        .execute()
      return { merged }
    })
  }
}

export default GamesRepository
