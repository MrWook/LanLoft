// fetch waits for an answer without end, so one request a proxy or a half-open connection never answers would hold
// the round for good, and skipWhileRunning would skip every round after it without a log line. Well below the time
// after which the LanLoft shows the agent as offline, so a hung request is logged long before that.
export const REQUEST_TIMEOUT_MS = 20_000

// The calls to the LanLoft follow no redirect: fetch drops the Authorization header on one to another origin (http to
// https behind Caddy), so the LanLoft would answer 401 and a good token would look wrong, and a 301 or 302 turns the
// POST of a report into a GET without a body. A download source may redirect, its fetch keeps the default.
export const LANLOFT_REDIRECT = 'manual' satisfies RequestInit['redirect']

// baseUrl and path: the --url of the agent and what it appended to it. A relative Location is resolved against the
// requested URL, and the target repeats the path, so the rest is the URL to start the agent with.
export const describeFailure = (
  step: string,
  response: Response,
  baseUrl: string,
  path: string,
): string => {
  if (response.status === 401) {
    return 'The token is wrong or no longer set, generate one in the settings of the LanLoft'
  }
  const location = response.headers.get('location')
  if (response.status >= 300 && response.status < 400 && location) {
    const resolved = URL.parse(location, `${baseUrl}${path}`)?.href ?? location
    const target = resolved.endsWith(path)
      ? resolved.slice(0, -path.length)
      : resolved
    return `The LanLoft redirects to ${target}, start the agent with that URL`
  }
  return `${step} failed with status ${response.status}`
}

// fetch only says "fetch failed", the reason (ECONNREFUSED, a DNS error) is its cause
export const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error)
  }
  return error.cause instanceof Error
    ? `${error.message} (${error.cause.message})`
    : error.message
}
