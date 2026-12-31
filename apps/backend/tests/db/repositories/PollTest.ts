import PollRepository from '../../../src/db/repository/Poll'
import pollTable, { PollTable } from '../../../src/db/schema/poll/poll'
import pollItemsTable from '../../../src/db/schema/poll/pollItems'
import pollVotesTable from '../../../src/db/schema/poll/pollVotes'
import { asc, eq } from 'drizzle-orm'

class PollTestRepository extends PollRepository {
  async seedEntry(
    overwriteEntry?: Partial<PollTable>,
    itemNames: string[] = ['someItem', 'otherItem'],
  ) {
    const values = {
      title: 'somePoll',
      description: 'someDescription',
      expires: new Date('2025-10-10T12:00:00.000Z'),
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      multiSelect: false,
      ...overwriteEntry,
    }
    const result = await this.db.insert(pollTable).values(values).execute()
    const id = result[0].insertId
    await this.db
      .insert(pollItemsTable)
      .values(itemNames.map((name) => ({ pollId: id, name })))
      .execute()

    const items = await this.findItems(id)
    return { ...values, id, items }
  }

  async findItems(pollId: number) {
    return await this.db
      .select()
      .from(pollItemsTable)
      .where(eq(pollItemsTable.pollId, pollId))
      .orderBy(asc(pollItemsTable.id))
      .execute()
  }

  async findVotes(pollId: number) {
    return await this.db
      .select()
      .from(pollVotesTable)
      .where(eq(pollVotesTable.pollId, pollId))
      .orderBy(asc(pollVotesTable.id))
      .execute()
  }

  async deleteAll() {
    // the items and votes go with the polls (onDelete cascade)
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(pollTable).execute()
  }
}

export default PollTestRepository
