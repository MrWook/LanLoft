import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { ResultSetHeader } from 'mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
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
  // users who claim the same machine at once cannot both win. A link held by a user who is not active is taken over
  // instead: such a user shows nowhere, so the chip offers the claim and no one else could free the machine but staff.
  // The update checks the holder's status in its own condition, so of two such claims at once only the first changes
  // the row and the second finds an active holder. It reports false for an unknown player and the caller's own link.
  async claim(playerId: number, userId: number): Promise<boolean> {
    const linkedAt = new Date()
    const inserted = await this.db
      .insert(etiPlayerLinksTable)
      .ignore()
      .select(
        sql`SELECT ${etiPlayersTable.source}, ${etiPlayersTable.sourceKey}, ${userId}, ${linkedAt} FROM ${etiPlayersTable} WHERE ${etiPlayersTable.id} = ${playerId}`,
      )
      .execute()
    if (inserted[0].affectedRows > 0) {
      return true
    }
    const [updated] = await this.db.execute(sql`
      UPDATE \`etiPlayerLinks\` AS link
      INNER JOIN \`etiPlayers\` AS player
        ON player.\`source\` = link.\`source\` AND player.\`sourceKey\` = link.\`sourceKey\`
      INNER JOIN \`users\` AS holder ON holder.\`id\` = link.\`userId\`
      SET link.\`userId\` = ${userId}, link.\`linkedAt\` = ${linkedAt}
      WHERE player.\`id\` = ${playerId} AND holder.\`status\` <> ${UserStatus.ACTIVE}
    `)
    // an UPDATE answers with a result header, which the type of execute does not know
    return (updated as ResultSetHeader).affectedRows > 0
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
