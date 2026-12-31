import usePermissions from '~/composables/usePermissions'
import useToast from '~/composables/utils/useToast'

// The auth middleware runs on a navigation only, so a page whose permission or menu entry was just revoked (or that the
// viewed group does not hold) stays open, with every action answered by a 403, unless the open route is checked again
// after the change. Reads the route when it runs, so the call is safe after an await.
export default (nuxtApp: ReturnType<typeof useNuxtApp> = useNuxtApp()) => {
  const { checkIfRouteIsAllowed } = usePermissions()
  const route = useRoute()
  const toast = useToast()

  // Resolves true when it left the page.
  return () => {
    if (!checkIfRouteIsAllowed(route.path)) {
      // Without a word the user would find themselves on the home page, as if a click had gone wrong.
      toast.info(nuxtApp.$i18n.t('pageNoLongerAllowed'))
      void navigateTo('/')
      return true
    }
    return false
  }
}
