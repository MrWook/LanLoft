import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { and, eq } from 'drizzle-orm'
import etiPlayersTable from '../schema/independent/etiPlayers'
import etiPlayerLinksTable from '../schema/independent/etiPlayerLinks'
import usersTable from '../schema/users'
import isMissingReference from '../isMissingReference'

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

  // The claim runs in one transaction that locks the link row before it decides, so the link cannot change or vanish
  // between the check and the write: of two claims at once the second waits and then sees the first one's link. A
  // link held by a user who is not active is taken over: such a user shows nowhere, so the chip offers the claim and
  // no one else could free the machine but staff. It reports false for an unknown player, a link an active user holds
  // and the caller's own link.
  async claim(playerId: number, userId: number): Promise<boolean> {
    return await this.db.transaction(
      async (tx) => {
        const player = await new EtiPlayerLinksRepository(tx).findPlayerKey(
          playerId,
        )
        if (!player) {
          return false
        }
        const isLinkOfPlayer = and(
          eq(etiPlayerLinksTable.source, player.source),
          eq(etiPlayerLinksTable.sourceKey, player.sourceKey),
        )
        const linkedAt = new Date()
        // Read committed takes no gap lock, so a missing link is not locked: a claim that inserts at the same time
        // makes the insert below find a duplicate, and the second pass locks and checks that claim's link.
        for (let pass = 0; pass < 2; pass += 1) {
          const links = await tx
            .select({ userId: etiPlayerLinksTable.userId })
            .from(etiPlayerLinksTable)
            .where(isLinkOfPlayer)
            .for('update')
            .execute()
          const link = links.at(0)
          if (!link) {
            const [inserted] = await tx
              .insert(etiPlayerLinksTable)
              .ignore()
              .values({ ...player, userId, linkedAt })
              .execute()
            if (inserted.affectedRows > 0) {
              return true
            }
            continue
          }
          if (link.userId === userId) {
            return false
          }
          // Only the link row is locked, not the holder's: a lock on a user row here, taken after the link's, could
          // deadlock with the deletion of a user, which locks the user first and then its links.
          const holders = await tx
            .select({ status: usersTable.status })
            .from(usersTable)
            .where(eq(usersTable.id, link.userId))
            .execute()
          const holder = holders.at(0)
          if (holder?.status === UserStatus.ACTIVE) {
            return false
          }
          await tx
            .update(etiPlayerLinksTable)
            .set({ userId, linkedAt })
            .where(isLinkOfPlayer)
            .execute()
          return true
        }
        return false
      },
      { isolationLevel: 'read committed' },
    )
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

  // Staff set or clear a link whoever holds it. It reports false for an unknown player and for a user deleted after the
  // route checked them, so clearing a player without a link succeeds.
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
    try {
      await this.db
        .insert(etiPlayerLinksTable)
        .values({ ...player, userId, linkedAt })
        .onDuplicateKeyUpdate({ set: { userId, linkedAt } })
        .execute()
    } catch (error) {
      if (isMissingReference(error, 'etiPlayerLinks_userId_users_id_fkey')) {
        return false
      }
      throw error
    }
    return true
  }

  private async findPlayerKey(playerId: number) {
    const players = await this.db
      .select({
        source: etiPlayersTable.source,
        sourceKey: etiPlayersTable.sourceKey,
      })
      .from(etiPlayersTable)
      .where(eq(etiPlayersTable.id, playerId))
      .execute()
    return players.at(0)
  }
}

export default EtiPlayerLinksRepository
