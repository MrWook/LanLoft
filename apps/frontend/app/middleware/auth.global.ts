import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import pathWithoutLocale from '~/utils/pathWithoutLocale'

const PROFILE_PATH = '/profile'

export default defineNuxtRouteMiddleware((to, from) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const { user, isExpired, logout } = useUser()
  // a visitor on `/en/...` stays on the English pages, the redirects below carry the prefix
  const localePath = useLocalePath()
  // `/en/admin/users` is the same page as `/admin/users`, and only the latter has a menu entry
  const path = pathWithoutLocale(to.path, useNuxtApp().$i18n.localeCodes.value)
  if (isExpired.value) {
    // dont wait for logout just redirect
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    logout()
    // home is public, and redirecting it to itself would loop until the logout above has reset the user
    if (path !== '/') {
      return navigateTo(localePath('/'))
    }
  }
  // the backend refuses everything else until then, logged out the page has nothing to show
  if (
    !isExpired.value &&
    user.value.mustChangePassword &&
    path !== PROFILE_PATH
  ) {
    return navigateTo(localePath(PROFILE_PATH))
  }
  if (!user.value.isLoggedIn && path === PROFILE_PATH) {
    return navigateTo(localePath('/'))
  }
  const isAllowedToNavigate = checkIfRouteIsAllowed(path)
  if (!isAllowedToNavigate) {
    if (to.fullPath === from.fullPath) {
      return navigateTo(localePath('/'))
    }
    return abortNavigation()
  }
})
