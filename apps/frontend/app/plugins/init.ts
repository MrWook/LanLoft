import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useTypes from '~/composables/useTypes'
import { dropPushSubscription } from '~/composables/utils/useNotificationOptIn'

export default defineNuxtPlugin(async () => {
  if (!import.meta.server) {
    // A session that expired while the browser was closed has no logout, so its push subscription would stay for
    // whoever opens the page next. The switch stays, a guest may have turned it on for the notifications of the tab.
    if (!useUser().user.value.isLoggedIn) {
      void dropPushSubscription()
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
