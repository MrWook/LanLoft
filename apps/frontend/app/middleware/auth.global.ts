import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import pathWithoutLocale from '~/utils/pathWithoutLocale'

const PROFILE_PATH = '/profile'

export default defineNuxtRouteMiddleware((to, from) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const { user, isExpired, logout } = useUser()
  // `/en/admin/users` is the same page as `/admin/users`, and only the latter has a menu entry
  const path = pathWithoutLocale(to.path, useNuxtApp().$i18n.localeCodes.value)
  if (isExpired.value) {
    // dont wait for logout just redirect
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    logout()
    // home is public, and redirecting it to itself would loop until the logout above has reset the user
    if (path !== '/') {
      return navigateTo('/')
    }
  }
  // the backend refuses everything else until then, logged out the page has nothing to show
  if (
    !isExpired.value &&
    user.value.mustChangePassword &&
    path !== PROFILE_PATH
  ) {
    return navigateTo(PROFILE_PATH)
  }
  if (!user.value.isLoggedIn && path === PROFILE_PATH) {
    return navigateTo('/')
  }
  const isAllowedToNavigate = checkIfRouteIsAllowed(path)
  if (!isAllowedToNavigate) {
    if (to.fullPath === from.fullPath) {
      return navigateTo('/')
    }
    return abortNavigation()
  }
})
