import { beforeEach, describe, expect, it, vi } from 'vitest'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useProfile from './useProfile'

vi.mock('~/composables/utils/useApiCall')

const fields = {
  nickname: 'Gordon',
  clanTag: 'HL',
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
}
const detail = { username: 'gordon', ...fields }

describe('useProfile', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    useUser().user.value.mustChangePassword = false
  })

  it('should not load the profile while the password has to change', async () => {
    grantPermissions('profileDetail')
    useUser().user.value.mustChangePassword = true

    const $profile = useProfile()
    await $profile.load()

    expect(useApiCall).not.toHaveBeenCalled()
    expect($profile.profile.value).toBeNull()
  })

  it('should load the profile when the user may see it', async () => {
    grantPermissions('profileDetail')
    vi.mocked(useApiCall).mockResolvedValue(detail)

    const $profile = useProfile()
    await $profile.load()

    expect(useApiCall).toHaveBeenCalledWith('/profile', {})
    expect($profile.profile.value).toEqual(detail)
  })

  it('should report a load that failed before a profile arrived', async () => {
    grantPermissions('profileDetail')
    vi.mocked(useApiCall).mockResolvedValue(null)

    const $profile = useProfile()
    await $profile.load()

    expect($profile.isLoadFailed.value).toBe(true)
    expect($profile.profile.value).toBeNull()

    vi.mocked(useApiCall).mockResolvedValue(detail)
    await $profile.load()

    expect($profile.isLoadFailed.value).toBe(false)
    expect($profile.profile.value).toEqual(detail)
  })

  it('should keep the shown profile when a reload fails', async () => {
    grantPermissions('profileDetail')
    vi.mocked(useApiCall).mockResolvedValue(detail)
    const $profile = useProfile()
    await $profile.load()

    vi.mocked(useApiCall).mockResolvedValue(null)
    await $profile.load()

    expect($profile.isLoadFailed.value).toBe(false)
    expect($profile.profile.value).toEqual(detail)
  })

  it('should not load the profile without the permission', async () => {
    const $profile = useProfile()
    await $profile.load()

    expect(useApiCall).not.toHaveBeenCalled()
    expect($profile.profile.value).toBeNull()
  })

  it('should save the fields and keep what the server stored', async () => {
    const stored = { ...detail, nickname: 'Freeman' }
    vi.mocked(useApiCall).mockResolvedValue(stored)
    const $profile = useProfile()

    const success = await $profile.save({ ...fields, nickname: ' Freeman ' })

    expect(success).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/profile',
      { method: 'put', body: { ...fields, nickname: ' Freeman ' } },
      'pages.profile.fields',
      expect.any(Function),
    )
    expect($profile.profile.value).toEqual(stored)
  })

  it('should report a failed save and remember a taken nickname', async () => {
    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _path, onError) => {
        onError?.('nicknameTaken')
        return null
      },
    )
    const $profile = useProfile()

    expect(await $profile.save(fields)).toBe(false)
    expect($profile.nicknameTaken.value).toBe(true)

    vi.mocked(useApiCall).mockResolvedValue(detail)
    await $profile.save(fields)
    expect($profile.nicknameTaken.value).toBe(false)
  })

  it.each([
    ['nicknameTaken', true],
    ['userNotFound', false],
    [undefined, false],
  ])(
    'should show the error code %s under the field instead of a toast: %s',
    async (code, isShownByField) => {
      let shownByField: boolean | undefined
      vi.mocked(useApiCall).mockImplementation(
        async (_url, _options, _path, onError) => {
          shownByField = onError?.(code)
          return null
        },
      )

      await useProfile().save(fields)

      expect(shownByField).toBe(isShownByField)
    },
  )
})
