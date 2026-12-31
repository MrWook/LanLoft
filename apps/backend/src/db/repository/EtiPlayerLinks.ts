import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, sql } from 'drizzle-orm'
import etiPlayersTable from '../schema/independent/etiPlayers'
import etiPlayerLinksTable from '../schema/independent/etiPlayerLinks'

class EtiPlayerLinksRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findByPlayerId(
    playerId: number,
  ): Promise<{ userId: number } | undefined> {
    const [link] = await this.db
      .select({ userId: etiPlayerLinksTable.userId })
      .from(etiPlayersTable)
      .innerJoin(
        etiPlayerLinksTable,
        and(
          eq(etiPlayerLinksTable.source, etiPlayersTable.source),
          eq(etiPlayerLinksTable.sourceKey, etiPlayersTable.sourceKey),
        ),
      )
      .where(eq(etiPlayersTable.id, playerId))
      .execute()
    return link
  }

  // One statement copies the player's source and key, and the primary key turns a second claim into a no-op, so two
  // users who claim the same machine at once cannot both win. It reports false for an unknown player too.
  async claim(playerId: number, userId: number): Promise<boolean> {
    const result = await this.db
      .insert(etiPlayerLinksTable)
      .ignore()
      .select(
        sql`SELECT ${etiPlayersTable.source}, ${etiPlayersTable.sourceKey}, ${userId}, ${new Date()} FROM ${etiPlayersTable} WHERE ${etiPlayersTable.id} = ${playerId}`,
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // The user id in the condition keeps a user from removing a link that belongs to someone else.
  async unclaim(playerId: number, userId: number): Promise<boolean> {
    const player = await this.findPlayerKey(playerId)
    if (!player) {
      return false
    }
    const result = await this.db
      .delete(etiPlayerLinksTable)
      .where(
        and(
          eq(etiPlayerLinksTable.source, player.source),
          eq(etiPlayerLinksTable.sourceKey, player.sourceKey),
          eq(etiPlayerLinksTable.userId, userId),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // Staff set or clear a link whoever holds it. It reports false only for an unknown player, so clearing a player
  // without a link succeeds.
  async set(playerId: number, userId: number | null): Promise<boolean> {
    const player = await this.findPlayerKey(playerId)
    if (!player) {
      return false
    }
    if (userId === null) {
      await this.db
        .delete(etiPlayerLinksTable)
        .where(
          and(
            eq(etiPlayerLinksTable.source, player.source),
            eq(etiPlayerLinksTable.sourceKey, player.sourceKey),
          ),
        )
        .execute()
      return true
    }
    const linkedAt = new Date()
    await this.db
      .insert(etiPlayerLinksTable)
      .values({ ...player, userId, linkedAt })
      .onDuplicateKeyUpdate({ set: { userId, linkedAt } })
      .execute()
    return true
  }

  private async findPlayerKey(playerId: number) {
    const [player] = await this.db
      .select({
        source: etiPlayersTable.source,
        sourceKey: etiPlayersTable.sourceKey,
      })
      .from(etiPlayersTable)
      .where(eq(etiPlayersTable.id, playerId))
      .execute()
    return player
  }
}

export default EtiPlayerLinksRepository
