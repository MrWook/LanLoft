import type { LooseObject } from '~~/apps/frontend/types'

const isNullOrEmptyString = (value: unknown): boolean => {
  return value !== null && value !== ''
}

export default function removeEmptyEntriesFromObject<O extends LooseObject>(
  obj: O,
  predicate: (value: unknown) => boolean = isNullOrEmptyString,
): O {
  return Object.entries(obj ?? {})
    .filter(([_, value]) => predicate(value))
    .reduce((acc, [k, v]) => ({ ...acc, [k]: v }), {}) as O
}
