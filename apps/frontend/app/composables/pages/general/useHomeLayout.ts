import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'
import type { HomeLayoutPayload } from '@repo/shared/src/api/profile/homeLayout.schema'
import {
  resolveHomeSections,
  type HomeLayout,
} from '@repo/shared/src/homeSections/resolveHomeSections'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import { defaultHomeLayout, useHomeLayoutState } from '~/utils/homeLayoutState'

const PATH = '/profile/home-layout'

// The viewer's own order and hidden sections of the home page. It loads once per user, and awaiting it in the page's
// setup lets the server render the page with the layout. A guest and a user who has to change the password get the
// party's order and request nothing.
export default async function useHomeLayout() {
  const { user } = useUser()
  const { settings } = useSettings()
  const { layout, loadedFor } = useHomeLayoutState()

  const load = async () => {
    const { userId } = user.value
    if (!userId || user.value.mustChangePassword) {
      layout.value = defaultHomeLayout()
      loadedFor.value = null
      return
    }
    if (loadedFor.value === userId) {
      return
    }
    // the previous user's layout must not show while this one loads
    layout.value = defaultHomeLayout()
    const response = await useApiCall<HomeLayoutPayload>(PATH, {})
    // a failed request keeps the default and is asked again by the next call
    if (response) {
      layout.value = response
      loadedFor.value = userId
    }
  }

  const sections = computed(() =>
    resolveHomeSections(settings.value.config.homeSections, layout.value),
  )

  // The page shows what the server answered, and a failed request keeps the layout as it is.
  const save = async (next: HomeLayout) => {
    const response = await useApiCall<HomeLayoutPayload>(
      PATH,
      { method: 'put', body: next },
      'pages.home.layout',
    )
    if (response) {
      layout.value = response
    }
  }

  const hide = async (section: HomeSection) => {
    if (layout.value.hiddenSections.includes(section)) {
      return
    }
    await save({
      order: layout.value.order,
      hiddenSections: [...layout.value.hiddenSections, section],
    })
  }

  const reset = async () => {
    await save(defaultHomeLayout())
  }

  await load()

  return { layout, sections, save, hide, reset }
}
