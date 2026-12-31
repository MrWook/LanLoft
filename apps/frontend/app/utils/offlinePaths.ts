// The pages that open from the worker's cache once visited. The patterns hold the path only, anchored at both ends.
export const OFFLINE_PATH_PATTERNS: readonly RegExp[] = [
  /^\/general\/(?:rules|faq|seating|attendees|downloads|poll)\/?$/,
  /^\/gaming\/(?:timetable|server|gameInformation)\/?$/,
  /^\/gaming\/gameInformation\/[^/]+\/?$/,
]

export function isOfflinePath(pathname: string): boolean {
  return OFFLINE_PATH_PATTERNS.some((pattern) => pattern.test(pathname))
}

// The service worker matches the whole URL, and nuxt.config.ts needs a RegExp it can serialise into sw.js (a function
// would lose the patterns it refers to), so this one is derived from the path patterns instead of written twice.
export const toUrlAlternative = (pattern: RegExp): string => {
  // slicing off the anchors would silently cut a character of a pattern without them
  if (!pattern.source.startsWith('^') || !pattern.source.endsWith('$')) {
    throw new Error(
      `The offline path pattern ${pattern.source} needs both anchors`,
    )
  }
  return pattern.source.slice(1, -1)
}

export const OFFLINE_URL_PATTERN = new RegExp(
  `^https?://[^/]+(?:${OFFLINE_PATH_PATTERNS.map(toUrlAlternative).join('|')})(?:[?#].*)?$`,
)
