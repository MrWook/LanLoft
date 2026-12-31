import type { LauncherSetting } from './launcherSettings.schema'

// An empty value keeps both spaces, as the launcher expects `key { value }` on every line.
export function formatLauncherIni(
  settings: readonly LauncherSetting[],
): string {
  return settings.map(({ key, value }) => `${key} { ${value} }\n`).join('')
}
