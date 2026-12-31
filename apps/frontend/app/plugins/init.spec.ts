import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import { dropPushSubscription } from '~/composables/utils/useNotificationOptIn'
import { forgetOfflineUserIfKnown } from '~/utils/offlineCache'
import init from './init'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/offlineCache', () => ({
  forgetOfflineUserIfKnown: vi.fn(),
}))
vi.mock('~/composables/utils/useNotificationOptIn', () => ({
  dropPushSubscription: vi.fn(),
  forgetNotifications: vi.fn(),
}))

// Specs run as the client (import.meta.server is unset), the loading on the
// server is covered by the specs of useSettings, useUser and useTypes
describe('init plugin', () => {
  it('should not load anything on the client, the server state is reused', async () => {
    await init(useNuxtApp())

    expect(useApiCall).not.toHaveBeenCalled()
  })

  // a session that expired while the browser was closed had no logout to remove its subscription
  it('should drop a push subscription left behind when nobody is logged in', async () => {
    await init(useNuxtApp())

    expect(dropPushSubscription).toHaveBeenCalledOnce()
  })

  it('should keep the push subscription of the user who is logged in', async () => {
    useUser().user.value.isLoggedIn = true

    await init(useNuxtApp())

    expect(dropPushSubscription).not.toHaveBeenCalled()
  })

  // the server has no localStorage and no Cache API, so only the browser can clear the pages of an ended session
  it('should clear the offline pages of a session that ended when nobody is logged in', async () => {
    await init(useNuxtApp())

    expect(forgetOfflineUserIfKnown).toHaveBeenCalledOnce()
  })

  it('should keep the offline pages of the user who is logged in', async () => {
    useUser().user.value.isLoggedIn = true

    await init(useNuxtApp())

    expect(forgetOfflineUserIfKnown).not.toHaveBeenCalled()
  })
})
