import usePermissions from '~/composables/usePermissions'
import useToast from '~/composables/utils/useToast'

// The auth middleware runs on a navigation only, so a page whose permission or menu entry was just revoked (or that the
// viewed group does not hold) stays open, with every action answered by a 403, unless the open route is checked again
// after the change. Reads the route when it runs, so the call is safe after an await.
export default (nuxtApp: ReturnType<typeof useNuxtApp> = useNuxtApp()) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const route = useRoute()
  const toast = useToast()
  const shownError = useError()

  // Resolves true when it left the page.
  return () => {
    // A refused page never opened: the error page shows in its place, says why and offers the login. Sending the guest
    // home from there would tell them a page they never had was taken away, and the first refresh of the live updates
    // runs the check while they log in.
    if (shownError.value) {
      return false
    }
    if (!checkIfRouteIsAllowed(route.path)) {
      // Without a word the user would find themselves on the home page, as if a click had gone wrong.
      toast.info(nuxtApp.$i18n.t('pageNoLongerAllowed'))
      void navigateTo('/')
      return true
    }
    return false
  }
}
