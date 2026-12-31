// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createSSRApp,
  defineComponent,
  effectScope,
  type EffectScope,
} from 'vue'
import { renderToString } from 'vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useNotificationOptIn, {
  dropPushSubscription,
  forgetNotifications,
} from './useNotificationOptIn'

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

const showNotification =
  vi.fn<(title: string, options: NotificationOptions) => Promise<void>>()
const registration = {
  pushManager: { subscribe, getSubscription },
  showNotification,
}

const stubServiceWorker = () => {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      // eslint-disable-next-line compat/compat
      ready: Promise.resolve(registration),
      // eslint-disable-next-line compat/compat
      getRegistration: () => Promise.resolve(registration),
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
    // jsdom does not count its page as secure, the browsers do for HTTPS and localhost
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    })
    scope = effectScope()
    setVisibility('hidden')
    stubNotification('granted')
    requestPermission.mockResolvedValue('granted')
    subscribe.mockResolvedValue(subscription)
    getSubscription.mockResolvedValue(null)
    unsubscribe.mockResolvedValue(true)
    showNotification.mockResolvedValue(undefined)
    vi.spyOn(console, 'warn').mockImplementation(vi.fn())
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
    it('should show no notification while the tab is visible', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      setVisibility('visible')
      const optIn = start()

      optIn.notify('Pizza ist da')
      await flushPromises()

      expect(notification).not.toHaveBeenCalled()
    })

    it('should notify with the party name while the tab is hidden', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      const optIn = start()

      optIn.notify('Pizza ist da')
      await flushPromises()

      expect(notification).toHaveBeenCalledExactlyOnceWith('Loft Party', {
        body: 'Pizza ist da',
      })
    })

    // Android Chrome has no Notification constructor for pages
    it('should show it through the service worker when there is one', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      stubServiceWorker()
      getSubscription.mockResolvedValue(null)
      const optIn = start()

      optIn.notify('Pizza ist da')
      await flushPromises()

      expect(showNotification).toHaveBeenCalledExactlyOnceWith('Loft Party', {
        body: 'Pizza ist da',
      })
      expect(notification).not.toHaveBeenCalled()
    })

    // the backend sends a push for it, which the service worker shows
    it('should not show it a second time when the browser has a push subscription', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      stubServiceWorker()
      getSubscription.mockResolvedValue(subscription)
      const optIn = start()

      optIn.notify('Pizza ist da')
      await flushPromises()

      expect(showNotification).not.toHaveBeenCalled()
      expect(notification).not.toHaveBeenCalled()
    })

    it('should not reject when the constructor throws', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      // a constructor mock has to be a function
      notification.mockImplementation(function () {
        throw new TypeError('Illegal constructor')
      })
      const optIn = start()

      expect(() => {
        optIn.notify('Pizza ist da')
      }).not.toThrow()
      await flushPromises()

      expect(console.warn).toHaveBeenCalledOnce()
    })

    it('should not reject when the service worker fails to show it', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      stubServiceWorker()
      showNotification.mockRejectedValue(new Error('no'))
      const optIn = start()

      optIn.notify('Pizza ist da')
      await flushPromises()

      expect(console.warn).toHaveBeenCalledOnce()
    })

    it('should not notify when the attendee did not opt in', async () => {
      start().notify('Pizza ist da')
      await flushPromises()

      expect(notification).not.toHaveBeenCalled()
    })

    it('should not notify without the permission of the browser', async () => {
      localStorage.setItem(STORAGE_KEY, 'true')
      stubNotification('denied')

      start().notify('Pizza ist da')
      await flushPromises()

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

    it('should unsubscribe in the browser when the server does not store the subscription', async () => {
      stubServiceWorker()
      vi.mocked(useApiCall)
        .mockResolvedValueOnce({ publicKey: 'AQAB' })
        .mockResolvedValueOnce(null)
      const optIn = start()

      await optIn.enable()

      expect(unsubscribe).toHaveBeenCalledOnce()
      expect(optIn.pushAvailable.value).toBe(false)
      expect(optIn.enabled.value).toBe(true)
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

    it('should stay opted in without push when the key request fails', async () => {
      stubServiceWorker()
      vi.mocked(useApiCall).mockRejectedValueOnce(new Error('offline'))
      const optIn = start()

      await optIn.enable()

      expect(optIn.enabled.value).toBe(true)
      expect(optIn.pushAvailable.value).toBe(false)
      expect(console.warn).toHaveBeenCalledOnce()
    })

    it('should log when subscribing fails', async () => {
      stubServiceWorker()
      offerKey('AQAB')
      subscribe.mockRejectedValue(new Error('no push service'))

      await start().enable()

      expect(console.warn).toHaveBeenCalledOnce()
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

    it('should log when the subscription can not be deleted', async () => {
      stubServiceWorker()
      getSubscription.mockResolvedValue(subscription)
      vi.mocked(useApiCall).mockRejectedValue(new Error('offline'))
      const optIn = start()

      await optIn.disable()

      expect(optIn.enabled.value).toBe(false)
      expect(console.warn).toHaveBeenCalledOnce()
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

  describe('state of the browser', () => {
    it('should know about an existing push subscription after a reload', async () => {
      stubServiceWorker()
      getSubscription.mockResolvedValue(subscription)

      const optIn = start()
      await flushPromises()

      expect(optIn.pushAvailable.value).toBe(true)
    })

    it('should tell when the browser blocks the notifications', () => {
      stubNotification('denied')

      expect(start().blocked.value).toBe(true)
    })

    it('should tell that the browser blocks them once the user refuses', async () => {
      stubNotification('default')
      requestPermission.mockResolvedValue('denied')
      const optIn = start()
      expect(optIn.blocked.value).toBe(false)

      await optIn.enable()

      expect(optIn.blocked.value).toBe(true)
    })
  })

  describe('rendering on the server', () => {
    type OptIn = ReturnType<typeof useNotificationOptIn>
    const host = (onSetup: (optIn: OptIn) => void) =>
      defineComponent({
        setup() {
          onSetup(useNotificationOptIn())
          return () => null
        },
      })

    it('should not read the browser while rendering, so the first render matches the server', async () => {
      stubServiceWorker()
      let optIn: OptIn | undefined

      await renderToString(
        createSSRApp(
          host((value) => {
            optIn = value
          }),
        ),
      )
      await flushPromises()

      expect(optIn!.checked.value).toBe(false)
      expect(optIn!.supported.value).toBe(false)
      expect(optIn!.insecure.value).toBe(false)
      expect(getSubscription).not.toHaveBeenCalled()
    })

    it('should read the browser once mounted', async () => {
      stubServiceWorker()
      stubNotification('denied')
      let optIn: OptIn | undefined

      mount(
        host((value) => {
          optIn = value
          // still the server's values during setup
          expect(value.supported.value).toBe(false)
        }),
      )
      await flushPromises()

      expect(optIn!.checked.value).toBe(true)
      expect(optIn!.supported.value).toBe(true)
      expect(optIn!.blocked.value).toBe(true)
    })
  })

  describe('secure context', () => {
    it('should be unsupported and insecure when the page is not served over HTTPS', () => {
      Object.defineProperty(window, 'isSecureContext', {
        configurable: true,
        value: false,
      })
      const optIn = start()

      expect(optIn.supported.value).toBe(false)
      expect(optIn.insecure.value).toBe(true)
    })

    it('should be supported in a secure context', () => {
      Object.defineProperty(window, 'isSecureContext', {
        configurable: true,
        value: true,
      })
      const optIn = start()

      expect(optIn.supported.value).toBe(true)
      expect(optIn.insecure.value).toBe(false)
    })
  })

  describe('forgetNotifications', () => {
    it('should delete the subscription on the server, unsubscribe and clear the flag', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')
      getSubscription.mockResolvedValue(subscription)
      vi.mocked(useApiCall).mockResolvedValue({})

      await forgetNotifications()

      expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/profile/push', {
        method: 'delete',
        body: { endpoint: 'https://push.example/abc' },
      })
      expect(unsubscribe).toHaveBeenCalledOnce()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    it('should only clear the flag without a subscription', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')

      await forgetNotifications()

      expect(useApiCall).not.toHaveBeenCalled()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    it('should not throw and still clear the flag when unsubscribing fails', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')
      getSubscription.mockResolvedValue(subscription)
      unsubscribe.mockRejectedValue(new Error('gone'))
      vi.mocked(useApiCall).mockResolvedValue({})

      await expect(forgetNotifications()).resolves.toBeUndefined()

      expect(console.warn).toHaveBeenCalledOnce()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })
  })

  describe('forgetNotifications without a session', () => {
    // an expired session can no longer delete it on the server, which drops the dead endpoint on its next push
    it('should unsubscribe and clear the flag without asking the server', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')
      getSubscription.mockResolvedValue(subscription)

      await forgetNotifications(false)

      expect(useApiCall).not.toHaveBeenCalled()
      expect(unsubscribe).toHaveBeenCalledOnce()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })
  })

  describe('dropPushSubscription', () => {
    it('should unsubscribe without asking the server and keep the switch', async () => {
      stubServiceWorker()
      localStorage.setItem(STORAGE_KEY, 'true')
      getSubscription.mockResolvedValue(subscription)

      await dropPushSubscription()

      expect(useApiCall).not.toHaveBeenCalled()
      expect(unsubscribe).toHaveBeenCalledOnce()
      expect(localStorage.getItem(STORAGE_KEY)).toBe('true')
    })

    it('should not throw when unsubscribing fails', async () => {
      stubServiceWorker()
      getSubscription.mockResolvedValue(subscription)
      unsubscribe.mockRejectedValue(new Error('gone'))

      await expect(dropPushSubscription()).resolves.toBeUndefined()

      expect(console.warn).toHaveBeenCalledOnce()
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
