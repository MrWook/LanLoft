// explicit, the auto-imported useStorage is Nitro's
import { promiseTimeout, useStorage } from '@vueuse/core'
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

const isSupported = () => {
  return typeof Notification !== 'undefined'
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

// Opt-in to system notifications: shown by the tab while it is hidden, and as web push once the party has VAPID
// keys, which reaches the attendee with the browser closed. The switch is stored per browser.
export default function useNotificationOptIn() {
  const { settings } = useSettings()
  // Read once mounted, so that the first render in the browser matches the server's, which can't know it
  const enabled = useStorage(STORAGE_KEY, false, findStorage(), {
    initOnMounted: true,
  })
  // known after enable() asked the server, the key route needs a login the announcement strip may not have
  const pushAvailable = ref(false)
  const supported = computed(isSupported)

  const subscribeToPush = async () => {
    const key = await useApiCall<PushKeyPayloadSchema>(apiPath, {})
    pushAvailable.value = Boolean(key?.publicKey)
    if (!key?.publicKey) {
      return
    }
    try {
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
      await useApiCall<unknown>(apiPath, {
        method: 'post',
        body: {
          endpoint,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
        } satisfies PushSubscribeBodySchema,
      })
    } catch {
      // The browser can refuse (e.g. no push service reachable). The notifications of the open tab still work.
      pushAvailable.value = false
    }
  }

  const enable = async () => {
    if (!isSupported()) {
      return
    }
    const permission = await Notification.requestPermission()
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
      await useApiCall<unknown>(apiPath, {
        method: 'delete',
        body: { endpoint } satisfies PushUnsubscribeBodySchema,
      })
    } catch {
      // the browser dropped the subscription already, the server drops the expired endpoint on its next push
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
    new Notification(settings.value.config.name, { body: text })
  }

  return { supported, enabled, pushAvailable, enable, disable, notify }
}
