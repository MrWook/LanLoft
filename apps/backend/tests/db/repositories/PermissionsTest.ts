import PermissionsRepository from '../../../src/db/repository/Permissions'
import permissionsTable, {
  PermissionsTable,
} from '../../../src/db/schema/permissions'
import { and, eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class PermissionsTestRepository extends PermissionsRepository {
  async seedEntry(overwriteEntry?: Partial<PermissionsTable>) {
    const values = {
      permissionGroupId: 1,
      routeName: randomUUID(),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(permissionsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(permissionGroupId: number, routeName: string) {
    await this.db
      .delete(permissionsTable)
      .where(
        and(
          eq(permissionsTable.permissionGroupId, permissionGroupId),
          eq(permissionsTable.routeName, routeName),
        ),
      )
      .execute()
  }
}

export default PermissionsTestRepository
