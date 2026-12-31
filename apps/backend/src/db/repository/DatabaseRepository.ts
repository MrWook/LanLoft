// import type { MySql2Database } from 'drizzle-orm/mysql2'
// import { eq } from 'drizzle-orm'
// import type { MySqlTable } from 'drizzle-orm/mysql-core'
//
// abstract class DatabaseRepository<Table extends MySqlTable, TableNew> {
//   constructor(
//     private db: MySql2Database,
//     private table: Table,
//   ) {
//     this.db = db
//   }
//
//   async findAll(): Promise<Table[]> {
//     return await this.db.select().from(this.table).execute()
//   }
//
//   async findById(id: number): Promise<Table | null> {
//     const result = await this.db
//       .select()
//       .from(this.table)
//       .where(eq(this.table.id, id))
//       .execute()
//     return result.length ? result[0] : null
//   }
//
//   async create(data: TableNew): Promise<Table> {
//     const result = await this.db.insert(this.table).values(data).execute()
//     return {
//       id: result[0].insertId,
//       ...data,
//     }
//   }
//
//   async update(id: number, data: Partial<TableNew>): Promise<Table | null> {
//     await this.db
//       .update(this.table)
//       .set(data)
//       .where(eq(this.table.id, id))
//       .execute()
//     return await this.findById(id)
//   }
//
//   async delete(id: number): Promise<boolean> {
//     const result = await this.db
//       .delete(this.table)
//       .where(eq(this.table.id, id))
//       .execute()
//     return result[0].affectedRows > 0
//   }
// }
//
// export default DatabaseRepository
