export const AUDIT_CHANGE_MAX_LENGTH = 2000
export const REDACTED = '[redacted]'

const ANSWER_MAX_LENGTH = 64 * 1024
const MAX_DEPTH = 5
const MAX_ARRAY_ENTRIES = 20
const SECRET_KEY = /password|token|secret|p256dh|^auth$|^keys$/i
// Flags whose names match a secret but hold no secret, and an audit wants to show who set them.
const HARMLESS_KEYS = new Set(['mustChangePassword'])
const isSecretKey = (key: string): boolean =>
  SECRET_KEY.test(key) && !HARMLESS_KEYS.has(key)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

interface Limits {
  maxDepth: number
  maxArrayEntries: number
  // the keys the route names as secret beyond SECRET_KEY, such as the URL of a webhook
  secretKeys: ReadonlySet<string>
}

const BODY_LIMITS = {
  maxDepth: MAX_DEPTH,
  maxArrayEntries: MAX_ARRAY_ENTRIES,
}
// The explicit change is never cut, so only its secrets are replaced.
const CHANGE_LIMITS = {
  maxDepth: Infinity,
  maxArrayEntries: Infinity,
}

const redact = (
  value: unknown,
  depth: number,
  seen: WeakSet<object>,
  limits: Limits,
): unknown => {
  if (value === null || value === undefined) return value
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'function' || typeof value === 'symbol') return undefined
  if (typeof value !== 'object') return value
  // An invalid date would throw in toISOString, and JSON shows it as null as well.
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString()
  }
  if (seen.has(value)) return '[circular]'
  if (depth >= limits.maxDepth) return '…'
  seen.add(value)
  try {
    if (Array.isArray(value)) {
      const entries = value
        .slice(0, limits.maxArrayEntries)
        .map((entry) => redact(entry, depth + 1, seen, limits))
      if (value.length > limits.maxArrayEntries) {
        entries.push(`…+${value.length - limits.maxArrayEntries}`)
      }
      return entries
    }
    // A multipart part carries its stream and a back-reference to every part, so it is reduced to what a person would
    // recognise before anything walks into it.
    const part = value as Record<string, unknown>
    if (part.type === 'file' && typeof part.filename === 'string') {
      return part.filename
    }
    if (part.type === 'field' && 'value' in part) {
      return redact(part.value, depth + 1, seen, limits)
    }
    const result: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(part)) {
      result[key] =
        isSecretKey(key) || limits.secretKeys.has(key)
          ? REDACTED
          : redact(entry, depth + 1, seen, limits)
    }
    return result
  } finally {
    // Only a real ancestor is a cycle: the same object under two keys is shown twice.
    seen.delete(value)
  }
}

const safeStringify = (value: unknown): string => {
  try {
    return JSON.stringify(value)
  } catch {
    return '[unserializable]'
  }
}

// The secret keys are the route's `auditSecretKeys`, redacted at any depth like the ones SECRET_KEY matches
export const summarizeChange = (
  body: unknown,
  change?: Record<string, unknown>,
  secretKeys: readonly string[] = [],
): string | null => {
  const keys = new Set(secretKeys)
  const redactedBody = redact(body, 0, new WeakSet(), {
    ...BODY_LIMITS,
    secretKeys: keys,
  })
  const bodyPart =
    isRecord(redactedBody) || Array.isArray(redactedBody) ? redactedBody : {}
  const hasBody = Array.isArray(bodyPart)
    ? bodyPart.length > 0
    : Object.keys(bodyPart).length > 0
  const redactedChange =
    change === undefined
      ? undefined
      : (redact(change, 0, new WeakSet(), {
          ...CHANGE_LIMITS,
          secretKeys: keys,
        }) as Record<string, unknown>)
  const hasChange =
    redactedChange !== undefined && Object.keys(redactedChange).length > 0

  if (!hasBody && !hasChange) {
    return null
  }

  if (!hasChange) return capBody(safeStringify(bodyPart))

  // The change is never cut: when it does not fit beside the body, the body gives way.
  const merged = safeStringify(
    Array.isArray(bodyPart)
      ? { body: bodyPart, ...redactedChange }
      : { ...bodyPart, ...redactedChange },
  )
  if (merged.length <= AUDIT_CHANGE_MAX_LENGTH || !hasBody) return merged
  return safeStringify({ body: '…', ...redactedChange })
}

const capBody = (json: string): string =>
  json.length <= AUDIT_CHANGE_MAX_LENGTH
    ? json
    : `${json.slice(0, AUDIT_CHANGE_MAX_LENGTH - 1)}…`

const toInteger = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value)
  return null
}

export const findTargetId = (
  params: unknown,
  answerId: number | null,
): number | null => {
  if (isRecord(params)) {
    const id = toInteger(params.id)
    if (id !== null) return id
    for (const [name, value] of Object.entries(params)) {
      if (!name.endsWith('Id')) continue
      const found = toInteger(value)
      if (found !== null) return found
    }
  }
  return answerId
}

export const readAnswerId = (payload: unknown): number | null => {
  if (typeof payload !== 'string' || payload.length > ANSWER_MAX_LENGTH) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(payload)
    if (isRecord(parsed) && Number.isInteger(parsed.id)) {
      return parsed.id as number
    }
  } catch {
    // Not JSON: the answer has no id to offer.
  }
  return null
}

export const isAudited = (
  method: string,
  config: { isPermissionNeeded?: boolean; audit?: boolean },
): boolean => {
  if (config.audit !== undefined) return config.audit
  if (!config.isPermissionNeeded) return false
  return method !== 'GET' && method !== 'HEAD'
}
