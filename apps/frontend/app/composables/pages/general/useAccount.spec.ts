import { beforeEach, describe, expect, it, vi } from 'vitest'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'
import { forgetNotifications } from '~/composables/utils/useNotificationOptIn'
import download from '~/utils/download'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useAccount from './useAccount'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/download', () => ({ default: vi.fn() }))
vi.mock('~/composables/utils/useNotificationOptIn', () => ({
  dropPushSubscription: vi.fn(),
  forgetNotifications: vi.fn(),
}))

describe('useAccount', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(download).mockReset()
    vi.mocked(forgetNotifications).mockReset()
    vi.mocked(navigateTo).mockReset()
    useUser().user.value.isLoggedIn = true
    useUser().user.value.username = 'gordon'
  })

  it('should follow the permissions of the two routes', () => {
    grantPermissions('profileExport')

    const $account = useAccount()

    expect($account.isAllowedToExport.value).toBe(true)
    expect($account.isAllowedToDelete.value).toBe(false)
  })

  it('should delete the account with the password, forget the user and go to the start page', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    const success = await useAccount().deleteAccount('pw')

    expect(success).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/profile',
      { method: 'delete', body: { password: 'pw' } },
      'pages.profile.account.delete',
    )
    expect(useUser().user.value.isLoggedIn).toBe(false)
    expect(useUser().user.value.username).toBeNull()
    expect(forgetNotifications).toHaveBeenCalledExactlyOnceWith(false)
    expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('should keep the user and stay on the page when the deletion fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    const success = await useAccount().deleteAccount('pw')

    expect(success).toBe(false)
    expect(useUser().user.value.isLoggedIn).toBe(true)
    expect(forgetNotifications).not.toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('should download the data as lanloft-data.json', async () => {
    const file = new Blob(['{}'])
    vi.mocked(useApiCall).mockResolvedValue(file)

    const success = await useAccount().exportData()

    expect(success).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/profile/export',
      { method: 'get', responseType: 'blob' },
      'pages.profile.account.export',
    )
    expect(download).toHaveBeenCalledExactlyOnceWith(file, 'lanloft-data.json')
  })

  it('should download nothing when the export fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useAccount().exportData()).toBe(false)
    expect(download).not.toHaveBeenCalled()
  })
})
