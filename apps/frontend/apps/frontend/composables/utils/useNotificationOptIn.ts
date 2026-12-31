// explicit, the auto-imported useStorage is Nitro's
import { promiseTimeout, tryOnMounted, useStorage } from '@vueuse/core'
import {
  type PushKeyPayloadSchema,
  type PushSubscribeBodySchema,
  type PushUnsubscribeBodySchema,
} from '@repo/shared/src/api/profile/push.schema'
import useApiCall from '~/composables/utils/useApiCall'
import urlBase64ToUint8Array from '~/composables/utils/urlBase64ToUint8Array'
import useSettings from '~/composables/useSettings'

const STORAGE_KEY = 'lanloft.notifications'
const apiPath = '/profile/push'
// Without a registered service worker (e.g. in dev, where the PWA is off) `ready` never resolves
export const SERVICE_WORKER_WAIT_MS = 3_000

// Reading window.localStorage throws where the user blocked the site's storage, and on the server
const findStorage = () => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

// Notifications and push need a secure context, a page over plain HTTP gets no Notification permission nor service
// worker. Only an explicit false counts, the browsers without the property are not told they are insecure.
const isInsecure = () => {
  return typeof window !== 'undefined' && !window.isSecureContext
}

const isSupported = () => {
  return typeof Notification !== 'undefined' && !isInsecure()
}

// The registration of the service worker, undefined where there is none. Unlike `ready` it doesn't wait for one
// to be registered, so a page without a worker (e.g. in dev, where the PWA is off) learns that at once.
const findRegistration = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return undefined
  }
  // eslint-disable-next-line compat/compat
  return await navigator.serviceWorker.getRegistration()
}

// The push manager of the service worker, undefined where there is none
const findPushManager = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return undefined
  }
  // Push is an enhancement, the browsers without a service worker or Promise.race skip it
  // eslint-disable-next-line compat/compat
  const registration = await Promise.race([
    // eslint-disable-next-line compat/compat
    navigator.serviceWorker.ready,
    promiseTimeout(SERVICE_WORKER_WAIT_MS).then(() => undefined),
  ])
  return registration?.pushManager
}

// Unsubscribes this browser from push without telling the server, which drops the dead endpoint on its next push.
// For a subscription a session left behind when it ended without a logout: the next person on this browser must not
// get its pushes, and the tab shows no notification of its own while one exists. Never throws.
export const dropPushSubscription = async () => {
  try {
    await (
      await (await findRegistration())?.pushManager.getSubscription()
    )?.unsubscribe()
  } catch (error) {
    console.warn('Removing the web push subscription failed', error)
  }
}

// Called by the logout: the server must not keep pushing to this browser for the next person who uses it, and the
// switch starts off again. Only a session that still exists can delete the subscription on the server, an expired one
// just drops it in the browser. Never throws, the logout has to go on.
export const forgetNotifications = async (hasSession = true) => {
  if (hasSession) {
    try {
      const subscription = await (
        await findRegistration()
      )?.pushManager.getSubscription()
      if (subscription) {
        const { endpoint } = subscription
        await useApiCall<unknown>(apiPath, {
          method: 'delete',
          body: { endpoint } satisfies PushUnsubscribeBodySchema,
        })
        await subscription.unsubscribe()
      }
    } catch (error) {
      console.warn('Removing the web push subscription failed', error)
    }
  } else {
    await dropPushSubscription()
  }
  try {
    findStorage()?.removeItem(STORAGE_KEY)
  } catch (error) {
    console.warn('Clearing the notification setting failed', error)
  }
}

// Opt-in to system notifications: shown by the tab while it is hidden, and as web push once the party has VAPID
// keys, which reaches the attendee with the browser closed. The switch is stored per browser.
export default function useNotificationOptIn() {
  const { settings } = useSettings()
  // Read once mounted, so that the first render in the browser matches the server's, which can't know it
  const enabled = useStorage(STORAGE_KEY, false, findStorage(), {
    initOnMounted: true,
  })
  // true while the browser holds a push subscription, known after enable() asked the server for the key: the key
  // route needs a login the announcement strip may not have
  const pushAvailable = ref(false)
  // What the browser offers is read once mounted: the server knows none of it, and reading it during setup renders
  // the switch in the browser where the server rendered "unsupported", a hydration mismatch. `checked` tells when the
  // values are known.
  const checked = ref(false)
  const supported = ref(false)
  const insecure = ref(false)
  // the user refused the permission, which only the browser's site settings can undo
  const blocked = ref(false)

  const subscribeToPush = async () => {
    try {
      const key = await useApiCall<PushKeyPayloadSchema>(apiPath, {})
      if (!key?.publicKey) {
        return
      }
      const pushManager = await findPushManager()
      if (pushManager === undefined) {
        return
      }
      const subscription = await pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key.publicKey),
      })
      const { endpoint, keys } = subscription.toJSON()
      if (endpoint === undefined || keys === undefined) {
        return
      }
      const saved = await useApiCall<unknown>(apiPath, {
        method: 'post',
        body: {
          endpoint,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
        } satisfies PushSubscribeBodySchema,
      })
      // A subscription the server never stored gets no push, while the browser would count it as one after a reload
      // and the tab would no longer show the notifications itself
      if (saved === null) {
        await subscription.unsubscribe()
        pushAvailable.value = false
        return
      }
      pushAvailable.value = true
    } catch (error) {
      // The key route or the browser can fail (e.g. no push service reachable). The notifications of the open tab
      // still work.
      console.warn('Subscribing to web push failed', error)
      pushAvailable.value = false
    }
  }

  // After a reload the browser still holds the subscription
  const readSubscription = async () => {
    try {
      const subscription = await (
        await findRegistration()
      )?.pushManager.getSubscription()
      pushAvailable.value = Boolean(subscription)
    } catch (error) {
      console.warn('Reading the web push subscription failed', error)
    }
  }
  // Outside a component (a spec, a composable of a plugin) it runs right away
  tryOnMounted(() => {
    supported.value = isSupported()
    insecure.value = isInsecure()
    blocked.value = supported.value && Notification.permission === 'denied'
    checked.value = true
    if (supported.value) {
      void readSubscription()
    }
  })

  const enable = async () => {
    if (!isSupported()) {
      return
    }
    const permission = await Notification.requestPermission()
    blocked.value = permission === 'denied'
    if (permission !== 'granted') {
      enabled.value = false
      return
    }
    enabled.value = true
    await subscribeToPush()
  }

  const disable = async () => {
    enabled.value = false
    try {
      const subscription = await (await findPushManager())?.getSubscription()
      if (!subscription) {
        return
      }
      const { endpoint } = subscription
      await subscription.unsubscribe()
      pushAvailable.value = false
      await useApiCall<unknown>(apiPath, {
        method: 'delete',
        body: { endpoint } satisfies PushUnsubscribeBodySchema,
      })
    } catch (error) {
      // the server drops an expired endpoint on its next push anyway
      console.warn('Removing the web push subscription failed', error)
    }
  }

  const show = async (text: string) => {
    try {
      const registration = await findRegistration()
      // The backend sends a web push for it as well, which the service worker shows
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription) {
        return
      }
      const title = settings.value.config.name
      if (registration) {
        // Android Chrome has no Notification constructor for pages, only the worker can show one
        await registration.showNotification(title, { body: text })
      } else {
        new Notification(title, { body: text })
      }
    } catch (error) {
      // a failed notification must not break what called it, e.g. the announcement strip
      console.warn('Showing the notification failed', error)
    }
  }

  // Shows the text as system notification, only while the tab is hidden: a visible tab has the strip
  const notify = (text: string) => {
    if (
      !isSupported() ||
      !enabled.value ||
      Notification.permission !== 'granted' ||
      document.visibilityState !== 'hidden'
    ) {
      return
    }
    void show(text)
  }

  return {
    checked,
    supported,
    insecure,
    enabled,
    pushAvailable,
    blocked,
    enable,
    disable,
    notify,
  }
}
