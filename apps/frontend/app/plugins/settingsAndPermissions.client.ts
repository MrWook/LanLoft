import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'

// The menu, the party dates and the buttons a user sees come from the settings and the permissions, which an admin
// changes while every tab stays open, so the whole app follows them, not a single page. Runs after liveUpdates.client,
// the plugins load in alphabetical order.
export default defineNuxtPlugin((nuxtApp) => {
  const { getSettings } = useSettings()
  const { user, checkUser } = useUser()

  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.SETTINGS, () => {
    void getSettings()
  })
  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.PERMISSIONS, () => {
    // a guest holds no permissions (`/authenticate/me` answers none), so there is nothing of theirs to reload
    if (user.value.isLoggedIn) {
      void checkUser()
    }
  })
})
