import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useToast from '~/composables/utils/useToast'

// The menu, the party dates and the buttons a user sees come from the settings and the permissions, which an admin
// changes while every tab stays open, so the whole app follows them, not a single page. Runs after liveUpdates.client,
// the plugins load in alphabetical order.
export default defineNuxtPlugin((nuxtApp) => {
  const { getSettings } = useSettings()
  const { user, checkUser } = useUser()
  const { checkIfRouteIsAllowed } = usePermissions()
  const route = useRoute()
  const toast = useToast()

  // The auth middleware runs on a navigation only, so a page whose permission or menu entry was just revoked stays
  // open, with every action answered by a 403, unless the open route is checked again after the reload.
  const leaveRouteIfNotAllowed = () => {
    if (!checkIfRouteIsAllowed(route.path)) {
      // Without a word the user would find themselves on the home page, as if a click had gone wrong.
      toast.info(nuxtApp.$i18n.t('pageNoLongerAllowed'))
      void navigateTo('/')
    }
  }

  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.SETTINGS, () => {
    void getSettings().then(leaveRouteIfNotAllowed)
  })
  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.PERMISSIONS, () => {
    // a guest holds no permissions (`/authenticate/me` answers none), so there is nothing of theirs to reload
    if (user.value.isLoggedIn) {
      void checkUser().then(leaveRouteIfNotAllowed)
    }
  })
})
