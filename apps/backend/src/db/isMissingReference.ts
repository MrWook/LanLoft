// Whether the error is a row that names a missing row of another table through the named foreign key, e.g. one deleted
// after it was read. The driver's error, which Drizzle wraps in its own as the cause
const isMissingReference = (
  error: unknown,
  foreignKeyName: string,
): boolean => {
  let current: unknown = error
  while (current instanceof Error) {
    if (
      (current as { code?: unknown }).code === 'ER_NO_REFERENCED_ROW_2' &&
      current.message.includes(foreignKeyName)
    ) {
      return true
    }
    current = current.cause
  }
  return false
}

export default isMissingReference
