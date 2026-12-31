const MAX_ATTEMPTS = 3

// Whether the error is a deadlock, in which InnoDB rolled the statement back. The driver's error, which Drizzle wraps in
// its own as the cause
export const isDeadlock = (error: unknown): boolean => {
  let current: unknown = error
  while (current instanceof Error) {
    if ((current as { code?: unknown }).code === 'ER_LOCK_DEADLOCK') {
      return true
    }
    current = current.cause
  }
  return false
}

// Runs the work again when it deadlocked, up to MAX_ATTEMPTS times. An insert that reads the end of its own table, like
// the next position of a list, takes a shared lock on the gap at the end that a second such insert at the same moment
// holds as well, so InnoDB rolls one of them back, and running it again is all it takes.
const retryOnDeadlock = async <T>(work: () => Promise<T>): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work()
    } catch (error) {
      if (!isDeadlock(error) || attempt === MAX_ATTEMPTS) {
        throw error
      }
    }
  }
}

export default retryOnDeadlock
