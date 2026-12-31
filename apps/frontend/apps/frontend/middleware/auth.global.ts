import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

export default defineNuxtRouteMiddleware((to, from) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const { isExpired, logout } = useUser()
  if (isExpired.value) {
    // dont wait for logout just redirect
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    logout()
    // home is public, and redirecting it to itself would loop until the logout above has reset the user
    if (to.path !== '/') {
      return navigateTo('/')
    }
  }
  const isAllowedToNavigate = checkIfRouteIsAllowed(to.path)
  if (!isAllowedToNavigate) {
    if (to.fullPath === from.fullPath) {
      return navigateTo('/')
    }
    return abortNavigation()
  }
})
