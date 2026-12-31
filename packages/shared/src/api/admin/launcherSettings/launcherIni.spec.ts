import { describe, expect, it } from 'vitest'
import { formatLauncherIni } from './launcherIni'
import { LAUNCHER_BASE_KEYS } from './launcherSettings.schema'

describe('formatLauncherIni', () => {
  it('writes one key { value } line per entry with a trailing newline', () => {
    expect(
      formatLauncherIni([
        { key: 'lan_id', value: 'mlp' },
        { key: 'motd', value: 'Hi' },
      ]),
    ).toBe('lan_id { mlp }\nmotd { Hi }\n')
  })

  it('writes an empty value as two spaces', () => {
    expect(formatLauncherIni([{ key: 'motd', value: '' }])).toBe('motd {  }\n')
  })

  it('writes nothing for no entries', () => {
    expect(formatLauncherIni([])).toBe('')
  })

  it('lists the base keys in the seed order', () => {
    expect(LAUNCHER_BASE_KEYS).toEqual([
      'lan_title',
      'lan_id',
      'lan_url',
      'force_lan_mode',
      'force_http_only',
      'primary_color',
      'motd',
      'lan_server',
      'stats_url',
    ])
  })
})
