import PermissionGroupsRepository from '../../../src/db/repository/PermissionGroups'
import permissionGroupsTable, {
  PermissionGroupsTable,
} from '../../../src/db/schema/permissionGroups'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class PermissionGroupsTestRepository extends PermissionGroupsRepository {
  async seedEntry(overwriteEntry?: Partial<PermissionGroupsTable>) {
    const values = {
      name: randomUUID(),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(permissionGroupsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(permissionGroupsTable)
      .where(eq(permissionGroupsTable.id, id))
      .execute()
  }
}

export default PermissionGroupsTestRepository
