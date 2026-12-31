import type { MySql2Database } from 'drizzle-orm/mysql2'
import { inArray, sql } from 'drizzle-orm'
import usersTable from './schema/users'

// The ids of the rows of a raw select, whose rows the driver's type leaves untyped.
const idsOf = (rows: unknown): number[] =>
  Array.isArray(rows)
    ? rows.flatMap((row: unknown) => {
        if (typeof row !== 'object' || row === null || !('id' in row)) {
          return []
        }
        return typeof row.id === 'number' ? [row.id] : []
      })
    : []

// The foreign key check of an insert that names a user takes a shared lock on the user's row. A user's removal
// (`UsersRepository.remove`) locks that row first and the user's conversations and messages after it, so a chat
// write that locks a conversation or a message first and inserts a row of the user only then deadlocks with the
// removal. Such a write takes these shared locks first, in the order of the ids, so it waits for a removal instead,
// and answers the ids that still exist, as a user removed meanwhile is gone.
export const lockUsersForShare = async (
  transaction: Pick<MySql2Database, 'execute'>,
  userIds: readonly number[],
): Promise<Set<number>> => {
  const sortedIds = [...new Set(userIds)].sort(
    (first, second) => first - second,
  )
  if (sortedIds.length === 0) {
    return new Set()
  }
  // Drizzle writes `for share`, which MariaDB doesn't know, so the shared lock is spelt out.
  const [lockedUsers] = await transaction.execute(sql`
    select ${usersTable.id} from ${usersTable}
    where ${inArray(usersTable.id, sortedIds)}
    order by ${usersTable.id}
    lock in share mode
  `)
  return new Set(idsOf(lockedUsers))
}
