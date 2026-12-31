import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  inArray,
  notInArray,
} from 'drizzle-orm'
import pollTable, { PollTable, PollTableNew } from '../schema/poll/poll'
import pollItemsTable, { PollItemsTable } from '../schema/poll/pollItems'
import pollVotesTable from '../schema/poll/pollVotes'
import isMissingReference from '../isMissingReference'

export interface PollWithResults extends PollTable {
  items: { id: number; name: string; votes: number }[]
  // how many users voted
  voters: number
  // the items the given user voted for
  ownVotes: number[]
}

export interface PollDetails extends PollTable {
  items: PollItemsTable[]
  voters: number
}

export type PollUpdateResult = 'updated' | 'notFound' | 'multiSelectLocked'

// userMissing: the voter was deleted after the request was authenticated
export type PollVoteResult =
  | 'voted'
  | 'notFound'
  | 'expired'
  | 'alreadyVoted'
  | 'itemsInvalid'
  | 'userMissing'

export interface PollItemChange {
  id?: number
  name: string
}

class PollRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Every poll with its items and their vote counts, newest first
  async findAllWithResults(userId: number | null): Promise<PollWithResults[]> {
    const polls = await this.db
      .select()
      .from(pollTable)
      .orderBy(desc(pollTable.createdAt), desc(pollTable.id))
      .execute()
    if (!polls.length) {
      return []
    }

    const items = await this.db
      .select({
        id: pollItemsTable.id,
        pollId: pollItemsTable.pollId,
        name: pollItemsTable.name,
        votes: count(pollVotesTable.id),
      })
      .from(pollItemsTable)
      .leftJoin(pollVotesTable, eq(pollVotesTable.itemId, pollItemsTable.id))
      .groupBy(pollItemsTable.id, pollItemsTable.pollId, pollItemsTable.name)
      .orderBy(asc(pollItemsTable.id))
      .execute()
    const voters = await this.db
      .select({
        pollId: pollVotesTable.pollId,
        voters: countDistinct(pollVotesTable.userId),
      })
      .from(pollVotesTable)
      .groupBy(pollVotesTable.pollId)
      .execute()
    const ownVotes = await (userId === null
      ? []
      : this.db
          .select({
            pollId: pollVotesTable.pollId,
            itemId: pollVotesTable.itemId,
          })
          .from(pollVotesTable)
          .where(eq(pollVotesTable.userId, userId))
          .orderBy(asc(pollVotesTable.itemId))
          .execute())

    return polls.map((poll) => ({
      ...poll,
      items: items
        .filter((item) => item.pollId === poll.id)
        .map(({ id, name, votes }) => ({ id, name, votes })),
      voters: voters.find((entry) => entry.pollId === poll.id)?.voters ?? 0,
      ownVotes: ownVotes
        .filter((vote) => vote.pollId === poll.id)
        .map((vote) => vote.itemId),
    }))
  }

  async findDetails(id: number): Promise<PollDetails | null> {
    const result = await this.db
      .select()
      .from(pollTable)
      .where(eq(pollTable.id, id))
      .execute()
    if (!result.length) {
      return null
    }

    const items = await this.db
      .select()
      .from(pollItemsTable)
      .where(eq(pollItemsTable.pollId, id))
      .orderBy(asc(pollItemsTable.id))
      .execute()
    const [{ voters }] = await this.db
      .select({ voters: countDistinct(pollVotesTable.userId) })
      .from(pollVotesTable)
      .where(eq(pollVotesTable.pollId, id))
      .execute()

    return { ...result[0], items, voters }
  }

  async create(
    poll: PollTableNew,
    itemNames: string[],
  ): Promise<{ id: number }> {
    return await this.db.transaction(async (transaction) => {
      const [{ id }] = await transaction
        .insert(pollTable)
        .values(poll)
        .$returningId()
      await transaction
        .insert(pollItemsTable)
        .values(itemNames.map((name) => ({ pollId: id, name })))
        .execute()
      return { id }
    })
  }

  // Items with an id are renamed and the ones without are added, the items of the poll that are missing are
  // removed together with their votes. The poll stays locked like in `vote`, so a first vote can't arrive between
  // the check of the votes and a change of multiSelect.
  async update(
    id: number,
    poll: Partial<PollTableNew>,
    items: PollItemChange[],
  ): Promise<PollUpdateResult> {
    return await this.db.transaction(
      async (transaction) => {
        const lockedRows = await transaction
          .select({ multiSelect: pollTable.multiSelect })
          .from(pollTable)
          .where(eq(pollTable.id, id))
          .for('update')
          .execute()
        const locked = lockedRows.at(0)
        if (!locked) {
          return 'notFound'
        }

        // the votes of a multiple choice poll would not fit a single choice one and the other way round
        if (
          poll.multiSelect !== undefined &&
          poll.multiSelect !== locked.multiSelect
        ) {
          const votes = await transaction
            .select({ id: pollVotesTable.id })
            .from(pollVotesTable)
            .where(eq(pollVotesTable.pollId, id))
            .limit(1)
            .execute()
          if (votes.length) {
            return 'multiSelectLocked'
          }
        }

        await transaction
          .update(pollTable)
          .set(poll)
          .where(eq(pollTable.id, id))
          .execute()

        const keptIds = items.flatMap((item) =>
          item.id === undefined ? [] : [item.id],
        )
        await transaction
          .delete(pollItemsTable)
          .where(
            and(
              eq(pollItemsTable.pollId, id),
              keptIds.length
                ? notInArray(pollItemsTable.id, keptIds)
                : undefined,
            ),
          )
          .execute()

        for (const item of items) {
          if (item.id !== undefined) {
            await transaction
              .update(pollItemsTable)
              .set({ name: item.name })
              .where(
                and(
                  eq(pollItemsTable.id, item.id),
                  eq(pollItemsTable.pollId, id),
                ),
              )
              .execute()
          }
        }

        const newItems = items.filter((item) => item.id === undefined)
        if (newItems.length) {
          await transaction
            .insert(pollItemsTable)
            .values(newItems.map(({ name }) => ({ pollId: id, name })))
            .execute()
        }

        return 'updated'
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Ends the poll now, a poll that is closed already keeps its end. False when there is no such poll.
  async close(id: number, now: Date): Promise<boolean> {
    const result = await this.db
      .update(pollTable)
      .set({ expires: now })
      .where(and(eq(pollTable.id, id), gt(pollTable.expires, now)))
      .execute()
    if (result[0].affectedRows > 0) {
      return true
    }
    // nothing changed either for a poll that is closed already, which counts as closed
    const existingRows = await this.db
      .select({ id: pollTable.id })
      .from(pollTable)
      .where(eq(pollTable.id, id))
      .execute()
    const existing = existingRows.at(0)
    return existing !== undefined
  }

  // The items and votes go with it (onDelete cascade)
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(pollTable)
      .where(eq(pollTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // A vote is final, false when the user voted on the poll already. The poll stays locked until the votes are
  // stored, so two requests of the same user at the same time can't both vote.
  async vote(
    pollId: number,
    userId: number,
    itemIds: number[],
    now: Date,
  ): Promise<PollVoteResult> {
    return await this.db.transaction(
      async (transaction) => {
        // The route checks the expiry before, but a close that ran in between set it to its now; close updates the
        // row, so this lock waits for it and reads the expiry it wrote
        const polls = await transaction
          .select({
            expires: pollTable.expires,
            multiSelect: pollTable.multiSelect,
          })
          .from(pollTable)
          .where(eq(pollTable.id, pollId))
          .for('update')
          .execute()
        const poll = polls.at(0)
        if (!poll) {
          return 'notFound'
        }
        if (poll.expires <= now) {
          return 'expired'
        }

        // The route checks the items as well, but an edit that ran in between may have removed one or changed
        // multiSelect; the edit locks the poll too, so this reads what it left. A removed item would otherwise make the
        // foreign key of the votes refuse the insert.
        const items = await transaction
          .select({ id: pollItemsTable.id })
          .from(pollItemsTable)
          .where(
            and(
              eq(pollItemsTable.pollId, pollId),
              inArray(pollItemsTable.id, itemIds),
            ),
          )
          .execute()
        if (
          items.length !== itemIds.length ||
          (!poll.multiSelect && itemIds.length !== 1)
        ) {
          return 'itemsInvalid'
        }

        // No locking read: without a vote it would lock the gap of the index, which the votes of the user on other
        // polls share, and their inserts would deadlock. Read committed sees the votes of the transaction that held
        // the poll before.
        const existingVotes = await transaction
          .select({ id: pollVotesTable.id })
          .from(pollVotesTable)
          .where(
            and(
              eq(pollVotesTable.pollId, pollId),
              eq(pollVotesTable.userId, userId),
            ),
          )
          .limit(1)
          .execute()
        if (existingVotes.length) {
          return 'alreadyVoted'
        }

        try {
          await transaction
            .insert(pollVotesTable)
            .values(itemIds.map((itemId) => ({ pollId, itemId, userId })))
            .execute()
        } catch (error) {
          if (isMissingReference(error, 'pollVotes_userId_users_id_fkey')) {
            return 'userMissing'
          }
          throw error
        }
        return 'voted'
      },
      { isolationLevel: 'read committed' },
    )
  }
}

export default PollRepository
