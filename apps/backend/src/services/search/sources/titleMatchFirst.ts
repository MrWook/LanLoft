import { like, or, sql, type SQL } from 'drizzle-orm'
import type { AnyMySqlColumn } from 'drizzle-orm/mysql-core'

// Sorts the rows with a match in one of the title columns before those that match only elsewhere.
const titleMatchFirst = (
  pattern: string,
  ...titleColumns: AnyMySqlColumn[]
): SQL => {
  const isTitleMatch = or(
    ...titleColumns.map((column) => like(column, pattern)),
  )
  return sql`CASE WHEN ${isTitleMatch} THEN 0 ELSE 1 END`
}

export default titleMatchFirst
