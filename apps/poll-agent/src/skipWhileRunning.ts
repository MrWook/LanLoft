// A round can outlast the interval while servers time out, and overlapping rounds would report out of order.
export function skipWhileRunning(
  round: () => Promise<void>,
): () => Promise<void> {
  let isRunning = false
  return async () => {
    if (isRunning) {
      return
    }
    isRunning = true
    try {
      await round()
    } finally {
      isRunning = false
    }
  }
}
