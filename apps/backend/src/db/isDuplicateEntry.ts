// Whether the error is a duplicate entry of the named unique index ('PRIMARY' for the primary key). The driver's error,
// which Drizzle wraps in its own as the cause
const isDuplicateEntry = (error: unknown, indexName: string): boolean => {
  let current: unknown = error
  while (current instanceof Error) {
    if (
      (current as { code?: unknown }).code === 'ER_DUP_ENTRY' &&
      current.message.includes(indexName)
    ) {
      return true
    }
    current = current.cause
  }
  return false
}

export default isDuplicateEntry
