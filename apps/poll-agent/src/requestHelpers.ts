// fetch waits for an answer without end, so one request a proxy or a half-open connection never answers would hold
// the round for good, and skipWhileRunning would skip every round after it without a log line. Well below the time
// after which the LanLoft shows the agent as offline, so a hung request is logged long before that.
export const REQUEST_TIMEOUT_MS = 20_000

export const describeFailure = (step: string, response: Response): string =>
  response.status === 401
    ? 'The token is wrong or no longer set, generate one in the settings of the LanLoft'
    : `${step} failed with status ${response.status}`

// fetch only says "fetch failed", the reason (ECONNREFUSED, a DNS error) is its cause
export const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error)
  }
  return error.cause instanceof Error
    ? `${error.message} (${error.cause.message})`
    : error.message
}
