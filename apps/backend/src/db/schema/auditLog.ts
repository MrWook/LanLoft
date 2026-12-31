import {
  mysqlTable,
  varchar,
  datetime,
  mediumtext,
  int,
  index,
} from 'drizzle-orm/mysql-core'
import type { AuditScope } from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import usersTable from './users'
import permissionGroupsTable from './permissionGroups'

const auditLogTable = mysqlTable(
  'auditLog',
  {
    id: int('id').autoincrement().primaryKey(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // the row outlives the user, the username snapshot says who it was
    userId: int('userId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    username: varchar('username', { length: 191 }).notNull(),
    method: varchar('method', { length: 10 }).notNull(),
    routeName: varchar('routeName', { length: 191 }).notNull(),
    // the route pattern, never the concrete url
    url: varchar('url', { length: 255 }).notNull(),
    scope: varchar('scope', { length: 10 }).$type<AuditScope>().notNull(),
    targetId: int('targetId'),
    change: mediumtext('change'),
    // the group an admin viewed the app as when the row was written, gone with the group
    viewAsGroupId: int('viewAsGroupId').references(
      () => permissionGroupsTable.id,
      { onDelete: 'set null', onUpdate: 'restrict' },
    ),
  },
  (table) => [
    index('auditLog_createdAt_idx').on(table.createdAt),
    index('auditLog_username_idx').on(table.username),
    index('auditLog_routeName_idx').on(table.routeName),
    index('auditLog_targetId_idx').on(table.targetId),
    index('auditLog_scope_idx').on(table.scope),
  ],
)

export default auditLogTable

export type AuditLogTable = typeof auditLogTable.$inferSelect // return type when queried
export type AuditLogTableNew = typeof auditLogTable.$inferInsert // insert type
