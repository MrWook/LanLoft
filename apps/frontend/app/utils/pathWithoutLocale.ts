// The i18n module serves every page under the prefix of each language but the default one too (`/en/admin/users`),
// while the menu knows only the paths without it, so whatever compares a path with the menu strips the prefix first
export default function pathWithoutLocale(
  path: string,
  localeCodes: readonly string[],
) {
  const [, first] = path.split('/')
  if (!first || !localeCodes.includes(first)) {
    return path
  }
  const rest = path.slice(first.length + 1)
  return rest === '' ? '/' : rest
}
