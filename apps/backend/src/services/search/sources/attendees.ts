import { and, asc, eq, like, or } from 'drizzle-orm'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import usersTable from '../../../db/schema/users'
import type { SearchSource } from '../types'

// What the attendee list shows of a user, active users only like the list.
const attendeeSource: SearchSource = {
  kind: 'attendee',
  permission: 'attendeesList',
  menuKey: 'attendees',
  find: async (db, query) => {
    const rows = await db
      .select({
        id: usersTable.id,
        username: usersTable.username,
        nickname: usersTable.nickname,
      })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.status, UserStatus.ACTIVE),
          or(
            like(usersTable.nickname, query.pattern),
            like(usersTable.username, query.pattern),
            like(usersTable.clanTag, query.pattern),
          ),
        ),
      )
      .orderBy(asc(usersTable.nickname), asc(usersTable.username))
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'attendee',
      id: String(row.id),
      title: row.nickname ?? row.username,
      excerpt: null,
      path: `/general/attendees?highlight=${row.id}`,
    }))
  },
}

export default attendeeSource
