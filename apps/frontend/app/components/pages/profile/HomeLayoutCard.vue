<template>
  <LayoutWidget
    :title="$t('pages.home.layout.title')"
    :enable-header="true"
    :enable-content="true"
    data-testid="profile-home-layout"
  >
    <template #widget-content>
      <!-- The default on screen is no stored layout, so the list stays away until the viewer's own layout arrived. -->
      <HomeLayoutLoadFailed v-if="isLoadFailed" :on-retry="retry" />
      <template v-else>
        <p class="text-body-2 mb-2">{{ $t('pages.home.layout.hint') }}</p>
        <HomeSectionOrderList
          :sections="listed"
          :hidden="layout.hiddenSections"
          is-togglable
          :is-disabled="isSaving || !canEdit"
          @move="move"
          @reorder="reorder"
          @toggle="toggle"
        />
        <VBtn
          variant="text"
          class="mt-2"
          :disabled="isSaving || !canEdit"
          data-testid="home-layout-reset"
          @click="resetOnce"
        >
          {{ $t('pages.home.layout.reset') }}
        </VBtn>
      </template>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'
import { completeOrder } from '@repo/shared/src/homeSections/resolveHomeSections'
import HomeLayoutLoadFailed from '~/components/pages/general/HomeLayoutLoadFailed.vue'
import HomeSectionOrderList from '~/components/pages/profile/HomeSectionOrderList.vue'
import useHomeLayout from '~/composables/pages/general/useHomeLayout'
import usePermissions from '~/composables/usePermissions'
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import { homeSectionPages } from '~/utils/homeSectionPages'

const { settings } = useSettings()
const { userMenu, checkPermissionByRouteName } = usePermissions()
const canEdit = computed(() =>
  checkPermissionByRouteName('profileHomeLayoutEdit'),
)

const flatten = (menu: MenuRoutes[]): MenuRoutes[] =>
  menu.flatMap((entry) => (entry.children ? flatten(entry.children) : [entry]))

// The whole order, the sections that are hidden or whose page is not open included, so that a change of one row never
// moves the others.
const fullOrder = (order: readonly HomeSection[] | null) =>
  completeOrder(
    order ?? settings.value.config.homeSections,
    settings.value.config.homeSections,
  )

// Only the sections the viewer can bring back, i.e. the page behind it is on and the viewer may open it.
const isOffered = (section: HomeSection) => {
  const path = homeSectionPages[section]
  return (
    path === undefined ||
    flatten(userMenu.value).some((entry) => entry.props?.to === path)
  )
}

const { layout, isLoadFailed, retry, save, reset } = await useHomeLayout()

// A second click that builds its body from the layout before the first save has answered would undo the first, so the
// list waits for the answer.
const isSaving = ref(false)
const whileSaving = async (action: () => Promise<void>) => {
  isSaving.value = true
  try {
    await action()
  } finally {
    isSaving.value = false
  }
}
const saveOnce = (next: Parameters<typeof save>[0]) =>
  whileSaving(() => save(next))
const resetOnce = () => whileSaving(reset)

const listed = computed(() => fullOrder(layout.value.order).filter(isOffered))

const move = async (section: HomeSection, direction: -1 | 1) => {
  const order = fullOrder(layout.value.order)
  const neighbour = listed.value.at(listed.value.indexOf(section) + direction)
  if (neighbour === undefined) {
    return
  }
  const from = order.indexOf(section)
  const to = order.indexOf(neighbour)
  order[from] = neighbour
  order[to] = section
  await saveOnce({ order, hiddenSections: layout.value.hiddenSections })
}

// The list shows only the offered sections, so their new order fills the places they held, and the others keep theirs.
const reorder = async (sections: readonly HomeSection[]) => {
  const placed = [...sections]
  const order = fullOrder(layout.value.order).map((section) =>
    isOffered(section) ? (placed.shift() ?? section) : section,
  )
  await saveOnce({ order, hiddenSections: layout.value.hiddenSections })
}

const toggle = async (section: HomeSection, isShown: boolean) => {
  const others = layout.value.hiddenSections.filter(
    (hidden) => hidden !== section,
  )
  await saveOnce({
    order: layout.value.order,
    hiddenSections: isShown ? others : [...others, section],
  })
}
</script>
