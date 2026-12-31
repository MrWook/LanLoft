import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

const PROFILE_PATH = '/profile'

export default defineNuxtRouteMiddleware((to) => {
  const { checkRouteAccess } = usePermissions()
  const { user, isExpired, logout } = useUser()
  const { path } = to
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
  const access = checkRouteAccess(path)
  if (access !== 'allowed') {
    // Nuxt keeps an error that is already shown over a new one, so a second refused page would show the first one's
    // status and path, and a login would open the first page.
    const shownError = useError()
    if (shownError.value) {
      void clearError()
    }
    // The error page says why the page didn't open, a switched-off page is missing for everyone, while a guest is
    // offered the login there. The path lets it open the page once the login grants it.
    return abortNavigation(
      createError({
        status: access === 'off' ? 404 : 403,
        fatal: true,
        data: { path: to.fullPath },
      }),
    )
  }
})
