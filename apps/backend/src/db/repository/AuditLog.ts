import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, getTableColumns, lt, lte, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type {
  AuditLogFilter,
  AuditScope,
} from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import auditLogTable from '../schema/auditLog'
import type { AuditLogTable, AuditLogTableNew } from '../schema/auditLog'
import permissionsTable from '../schema/permissions'
import permissionGroupsTable from '../schema/permissionGroups'

// the seeded group of the attendees, matched by name like the permission migrations do
export const AUDIT_ATTENDEE_GROUP_NAME = ATTENDEE_PERMISSION_GROUP_NAME

export type AuditLogEntryRow = AuditLogTable & {
  viewAsGroupName: string | null
}

class AuditLogRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async create(
    entry: Omit<AuditLogTableNew, 'scope'> & { scope?: AuditScope },
  ): Promise<void> {
    // one statement derives the scope from the permissions at write time, so it costs no extra round trip and follows
    // changes made in the admin
    const scope = entry.scope ?? this.scopeOfRoute(entry.routeName)
    await this.db
      .insert(auditLogTable)
      .values({ ...entry, scope })
      .execute()
  }

  // The scope a row of the route gets, for a writer that has to know it before the insert
  async findScope(routeName: string): Promise<AuditScope> {
    const [row] = await this.db
      .select({ scope: this.scopeOfRoute(routeName) })
      .from(sql`dual`)
    return row.scope
  }

  private scopeOfRoute(routeName: string): SQL<AuditScope> {
    return sql<AuditScope>`(select if(exists(
        select 1 from ${permissionsTable}
        inner join ${permissionGroupsTable}
          on ${permissionGroupsTable.id} = ${permissionsTable.permissionGroupId}
        where ${permissionGroupsTable.name} = ${AUDIT_ATTENDEE_GROUP_NAME}
          and ${permissionsTable.routeName} = ${routeName}
      ), 'attendee', 'staff'))`
  }

  async find(
    filter: AuditLogFilter,
    limit: number,
  ): Promise<{ entries: AuditLogEntryRow[]; hasMore: boolean }> {
    const conditions: SQL[] = []
    if (filter.username !== undefined)
      conditions.push(eq(auditLogTable.username, filter.username))
    if (filter.routeName !== undefined)
      conditions.push(eq(auditLogTable.routeName, filter.routeName))
    if (filter.targetId !== undefined)
      conditions.push(eq(auditLogTable.targetId, filter.targetId))
    if (filter.scope !== undefined)
      conditions.push(eq(auditLogTable.scope, filter.scope))
    if (filter.until !== undefined)
      conditions.push(lte(auditLogTable.createdAt, new Date(filter.until)))
    if (filter.beforeId !== undefined)
      conditions.push(lt(auditLogTable.id, filter.beforeId))

    // one row more than asked for tells whether another page follows
    const rows = await this.db
      .select({
        ...getTableColumns(auditLogTable),
        viewAsGroupName: permissionGroupsTable.name,
      })
      .from(auditLogTable)
      .leftJoin(
        permissionGroupsTable,
        eq(permissionGroupsTable.id, auditLogTable.viewAsGroupId),
      )
      .where(and(...conditions))
      .orderBy(desc(auditLogTable.id))
      .limit(limit + 1)
      .execute()

    return { entries: rows.slice(0, limit), hasMore: rows.length > limit }
  }

  async findFilterOptions(): Promise<{
    usernames: string[]
    routeNames: string[]
  }> {
    const usernames = await this.db
      .selectDistinct({ username: auditLogTable.username })
      .from(auditLogTable)
      .orderBy(asc(auditLogTable.username))
      .execute()
    const routeNames = await this.db
      .selectDistinct({ routeName: auditLogTable.routeName })
      .from(auditLogTable)
      .orderBy(asc(auditLogTable.routeName))
      .execute()

    return {
      usernames: usernames.map((row) => row.username),
      routeNames: routeNames.map((row) => row.routeName),
    }
  }

  async deleteOlderThan(cutoff: Date): Promise<number> {
    const result = await this.db
      .delete(auditLogTable)
      .where(lt(auditLogTable.createdAt, cutoff))
      .execute()
    return result[0].affectedRows
  }
}

export default AuditLogRepository
