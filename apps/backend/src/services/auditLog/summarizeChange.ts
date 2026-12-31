export const AUDIT_CHANGE_MAX_LENGTH = 2000
export const REDACTED = '[redacted]'

const ANSWER_MAX_LENGTH = 64 * 1024
const MAX_DEPTH = 5
const MAX_ARRAY_ENTRIES = 20
const SECRET_KEY = /password|token|secret|p256dh|^auth$|^keys$/i

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const redact = (
  value: unknown,
  depth: number,
  seen: WeakSet<object>,
): unknown => {
  if (value === null || value === undefined) return value
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'function' || typeof value === 'symbol') return undefined
  if (typeof value !== 'object') return value
  if (value instanceof Date) return value.toISOString()
  if (seen.has(value)) return '[circular]'
  if (depth >= MAX_DEPTH) return '…'
  seen.add(value)
  try {
    if (Array.isArray(value)) {
      const entries = value
        .slice(0, MAX_ARRAY_ENTRIES)
        .map((entry) => redact(entry, depth + 1, seen))
      if (value.length > MAX_ARRAY_ENTRIES) {
        entries.push(`…+${value.length - MAX_ARRAY_ENTRIES}`)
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
      return redact(part.value, depth + 1, seen)
    }
    const result: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(part)) {
      result[key] = SECRET_KEY.test(key)
        ? REDACTED
        : redact(entry, depth + 1, seen)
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

export const summarizeChange = (
  body: unknown,
  change?: Record<string, unknown>,
): string | null => {
  const redactedBody = redact(body, 0, new WeakSet())
  const bodyPart = isRecord(redactedBody) ? redactedBody : {}
  const hasBody = Object.keys(bodyPart).length > 0
  const hasChange = change !== undefined && Object.keys(change).length > 0

  if (!hasBody && !hasChange) {
    return null
  }

  if (!hasChange) return capBody(safeStringify(bodyPart))

  // The change is never cut: when it does not fit beside the body, the body gives way.
  const merged = safeStringify({ ...bodyPart, ...change })
  if (merged.length <= AUDIT_CHANGE_MAX_LENGTH || !hasBody) return merged
  return safeStringify({ body: '…', ...change })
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
