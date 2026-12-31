// A `$t` for specs that need to see what a component puts into its texts: the key, followed by its parameters as JSON
// when it has any
export default function translateWithParams(
  key: string,
  params: Record<string, unknown> = {},
): string {
  return Object.keys(params).length > 0
    ? `${key} ${JSON.stringify(params)}`
    : key
}
