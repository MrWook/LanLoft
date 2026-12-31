// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useNotificationOptIn from './useNotificationOptIn'

vi.mock('~/composables/utils/useApiCall')

const STORAGE_KEY = 'lanloft.notifications'

let scope: EffectScope
// `new Notification(...)` of the browser
const notification =
  vi.fn<(title: string, options: NotificationOptions) => void>()
const requestPermission = vi.fn<() => Promise<NotificationPermission>>()
const subscribe =
  vi.fn<(options: PushSubscriptionOptionsInit) => Promise<unknown>>()
const getSubscription = vi.fn<() => Promise<unknown>>()
const unsubscribe = vi.fn<() => Promise<boolean>>()

const subscription = {
  endpoint: 'https://push.example/abc',
  toJSON: () => ({
    endpoint: 'https://push.example/abc',
    keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
  }),
  unsubscribe,
}

const stubNotification = (permission: NotificationPermission) => {
  vi.stubGlobal(
    'Notification',
    Object.assign(notification, { permission, requestPermission }),
  )
}

const stubServiceWorker = () => {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      // eslint-disable-next-line compat/compat
      ready: Promise.resolve({ pushManager: { subscribe, getSubscription } }),
    },
  })
}

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  })
}

// What the key route answers; the following requests succeed
const offerKey = (publicKey: string | null) => {
  vi.mocked(useApiCall).mockResolvedValueOnce({ publicKey })
  vi.mocked(useApiCall).mockResolvedValue({})
}

const start = () => scope.run(() => useNotificationOptIn())!

describe('useNotificationOptIn', () => {
  beforeEach(() => {
    localStorage.clear()
    scope = effectScope()
    setVisibility('hidden')
    stubNotification('granted')
    requestPermission.mockResolvedValue('granted')
    subscribe.mockResolvedValue(subscription)
    getSubscription.mockResolvedValue(null)
    unsubscribe.mockResolvedValue(true)
    useSettings().settings.value.config.name = 'Loft Party'
  })

  afterEach(() => {
    scope.stop()
    // @ts-expect-error -- only set by stubServiceWorker
    // eslint-disable-next-line compat/compat
    delete navigator.serviceWorker
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('notify', () => {
    it('should show no notification while the tab is visible', () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      setVisibility('visible')
      const optIn = start()

      optIn.notify('Pizza ist da')

      expect(notification).not.toHaveBeenCalled()
    })

    it('should notify with the party name while the tab is hidden', () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      const optIn = start()

      optIn.notify('Pizza ist da')

      expect(notification).toHaveBeenCalledExactlyOnceWith('Loft Party', {
        body: 'Pizza ist da',
      })
    })

    it('should not notify when the attendee did not opt in', () => {
      start().notify('Pizza ist da')

      expect(notification).not.toHaveBeenCalled()
    })

    it('should not notify without the permission of the browser', () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      stubNotification('denied')

      start().notify('Pizza ist da')

      expect(notification).not.toHaveBeenCalled()
    })

    it('should not throw where Notification does not exist', () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      vi.stubGlobal('Notification', undefined)
      const optIn = start()

      expect(optIn.supported.value).toBe(false)
      expect(() => {
        optIn.notify('Pizza ist da')
      }).not.toThrow()
    })
  })

  describe('enable', () => {
    it('should remember the opt-in and ask the browser for permission', async () => {
      stubServiceWorker()
      offerKey(null)
      const optIn = start()

      await optIn.enable()

      expect(requestPermission).toHaveBeenCalledOnce()
      expect(optIn.enabled.value).toBe(true)
      expect(localStorage.getItem(STORAGE_KEY)).toBe('true')
    })

    it('should stay off when the permission is refused', async () => {
      requestPermission.mockResolvedValue('denied')
      const optIn = start()

      await optIn.enable()

      expect(optIn.enabled.value).toBe(false)
      expect(useApiCall).not.toHaveBeenCalled()
    })

    it('should subscribe to push when the server offers a key', async () => {
      stubServiceWorker()
      offerKey('AQAB')
      const optIn = start()

      await optIn.enable()

      expect(useApiCall).toHaveBeenNthCalledWith(1, '/profile/push', {})
      expect(subscribe).toHaveBeenCalledOnce()
      const options = subscribe.mock.calls[0][0]
      expect(options.userVisibleOnly).toBe(true)
      // 'AQAB' is base64url for the bytes 1, 0, 1
      expect(Array.from(options.applicationServerKey as Uint8Array)).toEqual([
        1, 0, 1,
      ])
      expect(useApiCall).toHaveBeenNthCalledWith(2, '/profile/push', {
        method: 'post',
        body: {
          endpoint: 'https://push.example/abc',
          keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
        },
      })
      expect(optIn.pushAvailable.value).toBe(true)
    })

    it('should skip push when the server offers no key', async () => {
      stubServiceWorker()
      offerKey(null)
      const optIn = start()

      await optIn.enable()

      expect(subscribe).not.toHaveBeenCalled()
      expect(useApiCall).toHaveBeenCalledOnce()
      expect(optIn.pushAvailable.value).toBe(false)
      expect(optIn.enabled.value).toBe(true)
    })

    it('should stay opted in for the open tab when subscribing fails', async () => {
      stubServiceWorker()
      offerKey('AQAB')
      subscribe.mockRejectedValue(new Error('no push service'))
      const optIn = start()

      await optIn.enable()

      expect(optIn.enabled.value).toBe(true)
    })
  })

  describe('disable', () => {
    it('should unsubscribe and delete the subscription', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')
      getSubscription.mockResolvedValue(subscription)
      vi.mocked(useApiCall).mockResolvedValue({})
      const optIn = start()

      await optIn.disable()

      expect(unsubscribe).toHaveBeenCalledOnce()
      expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/profile/push', {
        method: 'delete',
        body: { endpoint: 'https://push.example/abc' },
      })
      expect(optIn.enabled.value).toBe(false)
      expect(localStorage.getItem(STORAGE_KEY)).toBe('false')
    })

    it('should only switch off without a subscription', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')
      const optIn = start()

      await optIn.disable()

      expect(useApiCall).not.toHaveBeenCalled()
      expect(optIn.enabled.value).toBe(false)
    })
  })

  describe('storage', () => {
    it('should work where the storage is blocked', async () => {
      vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('Access is denied', 'SecurityError')
      })
      vi.spyOn(console, 'error').mockImplementation(vi.fn())
      stubServiceWorker()
      offerKey(null)
      const optIn = start()

      await optIn.enable()

      expect(optIn.enabled.value).toBe(true)
    })
  })
})
