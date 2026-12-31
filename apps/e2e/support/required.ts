// A value the test depends on, in place of a non-null assertion: a missing one fails with its name instead of a
// TypeError further down
export const required = <T>(value: T | null | undefined, name: string): T => {
  if (value === null || value === undefined) {
    throw new Error(`${name} is missing`)
  }
  return value
}
