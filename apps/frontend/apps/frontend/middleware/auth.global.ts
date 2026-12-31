import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'

// eslint-disable-next-line consistent-return
export default defineNuxtRouteMiddleware((to, from) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const { isExpired, logout } = useUser()
  if (isExpired.value) {
    // dont wait for logout just redirect
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    logout()
    return navigateTo({ name: 'index' })
  }
  const isAllowedToNavigate = checkIfRouteIsAllowed(to.path)
  if (!isAllowedToNavigate) {
    if (to.fullPath === from.fullPath) {
      return navigateTo({ name: 'index' })
    }
    return abortNavigation()
  }
})
