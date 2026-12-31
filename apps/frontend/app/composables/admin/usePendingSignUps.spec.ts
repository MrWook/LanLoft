// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import usePendingSignUps from './usePendingSignUps'

vi.mock('~/composables/utils/useApiCall')

type PendingSignUps = ReturnType<typeof usePendingSignUps>

// The first count loads once the component mounts, so the host is the unit that runs it.
const host = (onSetup: (result: PendingSignUps) => void = () => undefined) =>
  defineComponent({
    setup() {
      onSetup(usePendingSignUps())
      return () => null
    },
  })

const setup = () => {
  let result: PendingSignUps | undefined
  mount(
    host((value) => {
      result = value
    }),
  )
  return result!
}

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

  it('should not load while rendering on the server', async () => {
    grantPermissions('usersPendingCount')

    await renderToString(createSSRApp(host()))
    await flushPromises()

    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should load once the permissions arrive after mounting', async () => {
    const { count } = setup()
    await flushPromises()
    expect(useApiCall).not.toHaveBeenCalled()

    grantPermissions('usersPendingCount')
    await flushPromises()

    expect(count.value).toBe(4)
  })

  it('should load once when the permissions arrive between setup and mount', async () => {
    mount(
      host(() => {
        grantPermissions('usersPendingCount')
      }),
    )
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledTimes(1)
  })

  it('should drop the count when the permission goes', async () => {
    grantPermissions('usersPendingCount')
    const { count } = setup()
    await flushPromises()
    expect(count.value).toBe(4)

    grantPermissions()
    await flushPromises()

    expect(count.value).toBe(0)
    expect(useApiCall).toHaveBeenCalledTimes(1)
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
