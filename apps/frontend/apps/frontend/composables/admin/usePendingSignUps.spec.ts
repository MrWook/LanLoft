import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import usePendingSignUps from './usePendingSignUps'

vi.mock('~/composables/utils/useApiCall')

const setup = () => effectScope().run(() => usePendingSignUps())!

describe('usePendingSignUps', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue({ count: 4 })
  })

  it('should not load without the permission', async () => {
    const { count } = setup()
    await flushPromises()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(count.value).toBe(0)
  })

  it('should load the count with the permission', async () => {
    grantPermissions('usersPendingCount')

    const { count } = setup()
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledWith('/admin/users/pending-count', {})
    expect(count.value).toBe(4)
  })

  it('should refresh when the users change', async () => {
    grantPermissions('usersPendingCount')
    const { count } = setup()
    await flushPromises()
    vi.mocked(useApiCall).mockResolvedValue({ count: 1 })

    publishLiveUpdate(LiveUpdateTopic.USERS)
    await flushPromises()

    expect(count.value).toBe(1)
  })

  it('should keep the last count when a reload fails', async () => {
    grantPermissions('usersPendingCount')
    const { count } = setup()
    await flushPromises()
    vi.mocked(useApiCall).mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.USERS)
    await flushPromises()

    expect(count.value).toBe(4)
  })
})
