import AuditLogRepository from '../../../src/db/repository/AuditLog'
import auditLogTable, { AuditLogTable } from '../../../src/db/schema/auditLog'
import { eq } from 'drizzle-orm'

class AuditLogTestRepository extends AuditLogRepository {
  async seedEntry(overwriteEntry?: Partial<AuditLogTable>) {
    const values = {
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      userId: null,
      username: 'audit-user',
      method: 'PUT',
      routeName: 'ordersBalanceEdit',
      url: '/api/admin/orders/:id',
      scope: 'staff' as const,
      targetId: null,
      change: null,
      ...overwriteEntry,
    }
    const result = await this.db.insert(auditLogTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(auditLogTable)
      .where(eq(auditLogTable.id, id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(auditLogTable).execute()
  }
}

export default AuditLogTestRepository
