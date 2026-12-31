// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useLanLoftVersion from './useLanLoftVersion'

vi.mock('~/composables/utils/useApiCall')

const payload = { current: '1.2.0', latest: '1.3.0', isUpdateAvailable: true }

describe('useLanLoftVersion', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    grantPermissions('settingsVersion')
  })

  it('should load the version', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)

    const { version, load } = useLanLoftVersion()
    await load()

    expect(version.value).toEqual({ status: 'ok', payload })
  })

  // the retry button stays with the focus on it until the answer arrives
  it('should keep the failed state while a retry is under way', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const { version, load } = useLanLoftVersion()
    await vi.waitFor(() => {
      expect(version.value).toEqual({ status: 'error' })
    })

    let answer: (value: typeof payload) => void = () => undefined
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const retry = load()

    expect(version.value).toEqual({ status: 'error' })
    answer(payload)
    await retry
    expect(version.value).toEqual({ status: 'ok', payload })
  })

  // a group without the permission never gets an answer, and the backend's refusal would toast on every visit
  it('should not ask without the permission', async () => {
    grantPermissions()

    const { version, load } = useLanLoftVersion()
    await load()

    expect(version.value).toEqual({ status: 'notAllowed' })
    expect(useApiCall).not.toHaveBeenCalled()
  })
})
