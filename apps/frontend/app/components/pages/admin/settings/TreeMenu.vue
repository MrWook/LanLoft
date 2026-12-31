<template>
  <VCol cols="12">
    <h3 class="text-subtitle-1 font-weight-medium">
      {{ $t('pages.settings.menuSelection') }}
    </h3>
    <p class="text-body-2 text-medium-emphasis" data-testid="tree-menu-hint">
      {{ $t('pages.settings.menuSelectionHint') }}
    </p>
    <VTreeview
      v-model:selected="selectedMenuEntries"
      selectable
      select-strategy="classic"
      :items="simpleMenu"
      item-value="key"
      item-text="title"
      :transition="true"
    />
  </VCol>
</template>

<script setup lang="ts">
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { activeMenuKeys } from '~/utils/menuSelection'
import { ALWAYS_ACTIVE_MENU_KEYS } from '@repo/shared/src/api/admin/settings/editSettings.schema'

export interface Props {
  modelValue?: string[]
}

defineEmits(['update:modelValue'])
const componentProps = withDefaults(defineProps<Props>(), {
  modelValue: () => [],
})
const selectedMenuEntries = useModelWrapper<string[]>(componentProps)

interface SimpleMenu extends Pick<MenuRoutes, 'key' | 'title'> {
  children?: SimpleMenu[]
  props?: { disabled: boolean; subtitle: string }
}
const simpleMenu = ref<SimpleMenu[]>([])

const { t } = useI18n()

// The server keeps the settings page switched on whatever the selection says, so its box can't be unticked. Only the
// page is locked: a locked group would also lock its other pages, and Vuetify leaves a disabled box out of the group's
// cascade, so unticking the section leaves the page ticked.
const isLocked = (entry: Readonly<MenuRoutes>, hasChildren: boolean) =>
  !hasChildren && ALWAYS_ACTIVE_MENU_KEYS.includes(entry.key)

const createSimpleMenu = (routes: readonly MenuRoutes[]): SimpleMenu[] => {
  return routes.reduce<SimpleMenu[]>((previousValue, entry) => {
    let children: SimpleMenu[] = []
    let hasChildren = false
    if (entry.children) {
      children = createSimpleMenu(entry.children)
      hasChildren = children.length > 0
    }
    previousValue.push({
      key: entry.key,
      title: entry.title,
      ...(hasChildren && { children }),
      ...(isLocked(entry, hasChildren) && {
        props: {
          disabled: true,
          subtitle: t('pages.settings.menuAlwaysOn'),
        },
      }),
    })
    return previousValue
  }, [])
}

const { menu } = useSettings()
onMounted(() => {
  selectedMenuEntries.value = activeMenuKeys(menu.value)
  simpleMenu.value = createSimpleMenu(menu.value)
})
</script>
