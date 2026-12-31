// Whether the error is a delete of a row that rows of another table still name through a restricting foreign key. The
// driver's error, which Drizzle wraps in its own as the cause
const isReferencedRow = (error: unknown): boolean => {
  let current: unknown = error
  while (current instanceof Error) {
    if ((current as { code?: unknown }).code === 'ER_ROW_IS_REFERENCED_2') {
      return true
    }
    current = current.cause
  }
  return false
}

export default isReferencedRow
