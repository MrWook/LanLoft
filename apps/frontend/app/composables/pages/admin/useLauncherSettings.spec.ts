import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import useLauncherSettings from './useLauncherSettings'

vi.mock('~/composables/utils/useApiCall')

const base = '/admin/launcher-settings'
const settings = [
  { key: 'lan_title', value: 'My LAN Party' },
  { key: 'lan_id', value: 'mlp' },
]

describe('useLauncherSettings', () => {
  it('should list the settings', async () => {
    vi.mocked(useApiCall).mockResolvedValue(settings)

    expect(await useLauncherSettings().apiList()).toEqual(settings)
    expect(useApiCall).toHaveBeenCalledWith(base, {})
  })

  it('should resolve null when the list failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useLauncherSettings().apiList()).toBeNull()
  })

  it('should send the whole list and return the saved one', async () => {
    vi.mocked(useApiCall).mockResolvedValue(settings)

    expect(await useLauncherSettings().apiEdit(settings)).toEqual(settings)
    expect(useApiCall).toHaveBeenCalledWith(base, {
      method: 'put',
      body: settings,
    })
  })
})
