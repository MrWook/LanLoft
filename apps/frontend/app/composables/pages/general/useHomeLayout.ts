import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'
import type { HomeLayoutPayload } from '@repo/shared/src/api/profile/homeLayout.schema'
import {
  resolveHomeSections,
  type HomeLayout,
} from '@repo/shared/src/homeSections/resolveHomeSections'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import { defaultHomeLayout, useHomeLayoutState } from '~/utils/homeLayoutState'

const PATH = '/profile/home-layout'
const MESSAGE_PATH = 'pages.home.layout'

// The viewer's own order and hidden sections of the home page. It loads once per user, and awaiting it in the page's
// setup lets the server render the page with the layout. A guest and a user who has to change the password get the
// party's order and request nothing, and so does a user whose group may not read the layout. It loads again when the
// user changes on an open page (the login dialog doesn't navigate), and saves nothing until the layout of the current
// user has arrived, as a save from the guest's default would overwrite the stored order and hidden sections.
export default async function useHomeLayout() {
  const { user } = useUser()
  const { settings } = useSettings()
  const { checkPermissionByRouteName } = usePermissions()
  const { layout, loadedFor, loadingFor } = useHomeLayoutState()

  const load = async () => {
    const { userId } = user.value
    if (!userId || user.value.mustChangePassword) {
      layout.value = defaultHomeLayout()
      loadedFor.value = null
      loadingFor.value = null
      return
    }
    if (loadedFor.value === userId || loadingFor.value === userId) {
      return
    }
    // The previous user's layout must not show while this one loads.
    layout.value = defaultHomeLayout()
    loadedFor.value = null
    // A request the backend refuses would only toast a 403 on every visit to the home page.
    if (!checkPermissionByRouteName('profileHomeLayoutDetail')) {
      loadedFor.value = userId
      return
    }
    loadingFor.value = userId
    const response = await useApiCall<HomeLayoutPayload>(PATH, {})
    // Another user logged in (or this one out) while the request ran, and their own load owns the state now.
    if (loadingFor.value !== userId) {
      return
    }
    loadingFor.value = null
    // A failed request keeps the default. The attempt counts for this user all the same, so the other callers of the
    // same page don't ask again and toast the failure a second time.
    if (response) {
      layout.value = response
    }
    loadedFor.value = userId
  }

  const isLoadedForUser = () =>
    user.value.userId !== null && loadedFor.value === user.value.userId

  const sections = computed(() =>
    resolveHomeSections(settings.value.config.homeSections, layout.value),
  )

  // The page shows what the server answered, and a failed request keeps the layout as it is.
  // The message path lets a caller say its own toast, e.g. the hint where a hidden card comes back.
  const save = async (next: HomeLayout, messagePath = MESSAGE_PATH) => {
    if (!isLoadedForUser()) {
      return
    }
    const { userId } = user.value
    const response = await useApiCall<HomeLayoutPayload>(
      PATH,
      { method: 'put', body: next },
      messagePath,
    )
    // A logout or another login while the request ran owns the state now, and must not show this user's layout.
    if (response && loadedFor.value === userId) {
      layout.value = response
    }
  }

  const hide = async (section: HomeSection, messagePath = MESSAGE_PATH) => {
    if (!isLoadedForUser() || layout.value.hiddenSections.includes(section)) {
      return
    }
    await save(
      {
        order: layout.value.order,
        hiddenSections: [...layout.value.hiddenSections, section],
      },
      messagePath,
    )
  }

  const reset = async () => {
    await save(defaultHomeLayout())
  }

  watch(
    () => [user.value.userId, user.value.mustChangePassword],
    () => {
      void load()
    },
  )

  await load()

  return { layout, sections, save, hide, reset }
}
