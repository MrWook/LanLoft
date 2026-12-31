import { type Static, Type } from '@fastify/type-provider-typebox'

// the lengths of the key and value columns of the launcherSettings table
export const LAUNCHER_KEY_MAX_LENGTH = 64
export const LAUNCHER_VALUE_MAX_LENGTH = 1000
export const LAUNCHER_KEY_PATTERN = '^[a-z0-9_]+$'
// The launcher reads a line as `key { value }`, so a line break or a brace in a value would end or split the entry.
export const LAUNCHER_VALUE_PATTERN = '^[^\\r\\n{}]*$'

export const launcherSettingTypebox = Type.Object({
  key: Type.String({
    minLength: 1,
    maxLength: LAUNCHER_KEY_MAX_LENGTH,
    pattern: LAUNCHER_KEY_PATTERN,
  }),
  value: Type.String({
    maxLength: LAUNCHER_VALUE_MAX_LENGTH,
    pattern: LAUNCHER_VALUE_PATTERN,
  }),
})
export type LauncherSetting = Static<typeof launcherSettingTypebox>

// The launcher reads the whole file on every start, so a script can't store tens of thousands of entries.
export const LAUNCHER_MAX_ENTRIES = 200

export const listLauncherSettingsPayloadSchema = Type.Array(
  launcherSettingTypebox,
)

// The PUT answers the saved list. It carries the list as it was loaded as well, and the backend refuses the save
// when another one changed the list meanwhile.
export const editLauncherSettingsBodySchema = Type.Object({
  loaded: Type.Array(launcherSettingTypebox, {
    maxItems: LAUNCHER_MAX_ENTRIES,
  }),
  settings: Type.Array(launcherSettingTypebox, {
    maxItems: LAUNCHER_MAX_ENTRIES,
  }),
})
export type EditLauncherSettingsBody = Static<
  typeof editLauncherSettingsBodySchema
>

export const LAUNCHER_BASE_SETTINGS = [
  { key: 'lan_title', value: 'My LAN Party' },
  { key: 'lan_id', value: 'mlp' },
  { key: 'lan_url', value: 'http://launcher.lan' },
  { key: 'force_lan_mode', value: '1' },
  { key: 'force_http_only', value: '0' },
  { key: 'primary_color', value: '#dd9e22' },
  {
    key: 'motd',
    value: 'Have fun! Contact @Admin if you have technical issues',
  },
  { key: 'lan_server', value: '1' },
  { key: 'stats_url', value: 'http://launcher.lan/api/gaming/playing/eti' },
] as const satisfies readonly LauncherSetting[]

export const LAUNCHER_BASE_KEYS: readonly string[] = LAUNCHER_BASE_SETTINGS.map(
  ({ key }) => key,
)
