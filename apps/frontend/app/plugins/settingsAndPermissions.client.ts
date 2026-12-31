import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useSettings from '~/composables/useSettings'
import useTypes from '~/composables/useTypes'
import useUser, { PROFILE_PATH } from '~/composables/useUser'
import useLeaveRouteIfNotAllowed from '~/composables/utils/useLeaveRouteIfNotAllowed'

// The menu, the party dates and the buttons a user sees come from the settings and the permissions, which an admin
// changes while every tab stays open, so the whole app follows them, not a single page. Runs after liveUpdates.client,
// the plugins load in alphabetical order.
export default defineNuxtPlugin((nuxtApp) => {
  const { getSettings } = useSettings()
  const { user, checkUser } = useUser()
  const { getTypes } = useTypes()

  const leaveRouteIfNotAllowed = useLeaveRouteIfNotAllowed(nuxtApp)
  const route = useRoute()

  // An admin may tick "must change password" without ending the session, and the backend then refuses everything but
  // the change, while the auth middleware sends to the profile on a navigation only. So the open page goes there at
  // once, before the route's own permission counts.
  const leaveForPasswordChange = () => {
    if (
      user.value.mustChangePassword &&
      route.path.toLowerCase() !== PROFILE_PATH
    ) {
      void navigateTo(PROFILE_PATH)
      return true
    }
    return false
  }

  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.SETTINGS, () => {
    void getSettings().then(leaveRouteIfNotAllowed)
  })
  // Resolves true when the page stays open
  const reloadUser = async () => {
    await checkUser()
    return !leaveForPasswordChange() && !leaveRouteIfNotAllowed()
  }

  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.PERMISSIONS, () => {
    // a guest holds no permissions (`/authenticate/me` answers none), so there is nothing of theirs to reload
    if (user.value.isLoggedIn) {
      void reloadUser()
    }
  })
  // The view-as picker and the users' group names come from the types, which init loads once, so a group another admin
  // creates, renames or deletes would stay out of date in an open tab, and picking a deleted one would fail. Only
  // logged-in users reach the pages that show them, so a guest's tab skips the reload.
  nuxtApp.$liveUpdates.subscribe(LiveUpdateTopic.PERMISSION_GROUPS, () => {
    if (user.value.isLoggedIn) {
      void getTypes()
    }
  })
  // A logout, a password change or a view-as in another tab changes the cookie this tab sends too, and the backend
  // closes its socket then. The menu, the badges and the banner still show the old user until checkUser loads the new
  // one. Unlike on PERMISSIONS it runs whatever this tab holds, as the tab's own state is what may be out of date. A page
  // that stays open shows what the server answered the old session (the own team of the start page, an editor's
  // download counts), so it loads its data again, as after a login or a logout in this tab.
  nuxtApp.$liveUpdates.onSessionEnded(() => {
    void reloadUser().then(async (isStaying) => {
      if (isStaying) {
        await nuxtApp.runWithContext(() => refreshNuxtData())
      }
    })
  })
})
