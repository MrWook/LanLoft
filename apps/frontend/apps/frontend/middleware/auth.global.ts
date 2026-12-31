import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

const PROFILE_PATH = '/profile'

export default defineNuxtRouteMiddleware((to, from) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const { user, isExpired, logout } = useUser()
  if (isExpired.value) {
    // dont wait for logout just redirect
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    logout()
    // home is public, and redirecting it to itself would loop until the logout above has reset the user
    if (to.path !== '/') {
      return navigateTo('/')
    }
  }
  // the backend refuses everything else until then, logged out the page has nothing to show
  if (
    !isExpired.value &&
    user.value.mustChangePassword &&
    to.path !== PROFILE_PATH
  ) {
    return navigateTo(PROFILE_PATH)
  }
  if (!user.value.isLoggedIn && to.path === PROFILE_PATH) {
    return navigateTo('/')
  }
  const isAllowedToNavigate = checkIfRouteIsAllowed(to.path)
  if (!isAllowedToNavigate) {
    if (to.fullPath === from.fullPath) {
      return navigateTo('/')
    }
    return abortNavigation()
  }
})
