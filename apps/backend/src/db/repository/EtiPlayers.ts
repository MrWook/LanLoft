import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, count, eq, sql } from 'drizzle-orm'
import etiPlayersTable, {
  EtiPlayer,
  EtiPlayerNew,
  EtiPlayerSource,
} from '../schema/independent/etiPlayers'

class EtiPlayersRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Runs the callback in one read-committed transaction, so a caller can read and write the player with the other
  // repositories on the same connection.
  async transaction<T>(
    callback: (tx: MySql2Database) => Promise<T>,
  ): Promise<T> {
    return await this.db.transaction(callback, {
      isolationLevel: 'read committed',
    })
  }

  // Holds the row until the transaction ends, so a second transaction that locks it waits for the first. A player
  // that does not exist yet takes no lock under read committed.
  async lockBySourceKey(
    source: EtiPlayerSource,
    sourceKey: string,
  ): Promise<EtiPlayer | undefined> {
    const [player] = await this.db
      .select()
      .from(etiPlayersTable)
      .where(
        and(
          eq(etiPlayersTable.source, source),
          eq(etiPlayersTable.sourceKey, sourceKey),
        ),
      )
      .for('update')
      .execute()
    return player
  }

  async upsert(player: EtiPlayerNew): Promise<number> {
    // firstSeenAt stays out of the update, so a known player keeps the time it first showed up. LAST_INSERT_ID(id)
    // makes the insert report the id of the updated row too. An update that changes nothing (the same report within
    // a second, lastSeenAt has no fractions) may report 0 depending on the server, so the row is read then.
    const updatable: Partial<EtiPlayerNew> = { ...player }
    delete updatable.firstSeenAt
    const result = await this.db
      .insert(etiPlayersTable)
      .values(player)
      .onDuplicateKeyUpdate({
        set: { ...updatable, id: sql`LAST_INSERT_ID(${etiPlayersTable.id})` },
      })
      .execute()
    if (result[0].insertId !== 0) {
      return result[0].insertId
    }
    const stored = await this.findBySourceKey(player.source, player.sourceKey)
    if (!stored) {
      throw new Error(
        `The eti player ${player.source}/${player.sourceKey} vanished after its upsert`,
      )
    }
    return stored.id
  }

  async findBySourceKey(
    source: EtiPlayerSource,
    sourceKey: string,
  ): Promise<EtiPlayer | undefined> {
    const [player] = await this.db
      .select()
      .from(etiPlayersTable)
      .where(
        and(
          eq(etiPlayersTable.source, source),
          eq(etiPlayersTable.sourceKey, sourceKey),
        ),
      )
      .execute()
    return player
  }

  async countBySource(source: EtiPlayerSource): Promise<number> {
    const [result] = await this.db
      .select({ players: count() })
      .from(etiPlayersTable)
      .where(eq(etiPlayersTable.source, source))
      .execute()
    return result.players
  }
}

export default EtiPlayersRepository
