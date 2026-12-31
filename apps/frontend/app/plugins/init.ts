import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useTypes from '~/composables/useTypes'
import { dropPushSubscription } from '~/composables/utils/useNotificationOptIn'
import { forgetOfflineUserIfKnown } from '~/utils/offlineCache'

export default defineNuxtPlugin(async () => {
  if (!import.meta.server) {
    // A session that expired while the browser was closed has no logout, so its push subscription and the cached pages
    // of its user would stay for whoever opens the page next. The server can't clear them, it has neither the
    // localStorage nor the Cache API. The switch stays, a guest may have turned it on for the notifications of the tab.
    if (!useUser().user.value.isLoggedIn) {
      void dropPushSubscription()
      void forgetOfflineUserIfKnown()
    }
    return
  }
  const $settings = useSettings()
  const $user = useUser()
  const $types = useTypes()

  await $settings.getSettings()
  await $user.checkUser()
  await $types.getTypes()
})
