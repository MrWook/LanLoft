import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import serverSecretsTable from '../schema/independent/serverSecrets'

class ServerSecretsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // INSERT IGNORE and then a select, so two starts at once end up with the value of whichever insert came first.
  async findOrCreate(name: string, create: () => string): Promise<string> {
    await this.db
      .insert(serverSecretsTable)
      .ignore()
      .values({ name, value: create() })
      .execute()
    const [row] = await this.db
      .select({ value: serverSecretsTable.value })
      .from(serverSecretsTable)
      .where(eq(serverSecretsTable.name, name))
      .execute()
    return row.value
  }

  async find(name: string): Promise<string | null> {
    const rows = await this.db
      .select({ value: serverSecretsTable.value })
      .from(serverSecretsTable)
      .where(eq(serverSecretsTable.name, name))
      .execute()
    return rows.at(0)?.value ?? null
  }

  async put(name: string, value: string): Promise<void> {
    await this.db
      .insert(serverSecretsTable)
      .values({ name, value })
      .onDuplicateKeyUpdate({ set: { value } })
      .execute()
  }

  async remove(name: string): Promise<void> {
    await this.db
      .delete(serverSecretsTable)
      .where(eq(serverSecretsTable.name, name))
      .execute()
  }
}

export default ServerSecretsRepository
