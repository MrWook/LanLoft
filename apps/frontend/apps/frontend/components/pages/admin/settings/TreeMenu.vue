<template>
  <VCol cols="12">
    <h4>
      {{ $t('pages.settings.menuSelection') }}
    </h4>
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
// eslint-disable-next-line import/extensions,import/no-unresolved
import { VTreeview } from 'vuetify/labs/VTreeview'
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import useModelWrapper from '~/composables/utils/useModelWrapper'

export interface Props {
  modelValue: string[]
}

defineEmits(['update:modelValue'])
const componentProps = withDefaults(defineProps<Props>(), {
  modelValue: () => [],
})
const selectedMenuEntries = useModelWrapper<string[]>(componentProps)

interface SimpleMenu extends Pick<MenuRoutes, 'key' | 'title'> {
  children?: SimpleMenu[]
}
const simpleMenu = ref<SimpleMenu[]>([])

const getPreselected = (routes: MenuRoutes[]) => {
  return routes
    .map((route): (string | boolean)[] => {
      if (route.children) {
        return getPreselected(route.children)
      }
      if (route.isActive) {
        return [route.key]
      }
      return [false]
    })
    .flat()
    .filter(Boolean) as string[]
}
const createSimpleMenu = (routes: MenuRoutes[]) => {
  // eslint-disable-next-line complexity,max-statements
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
    })
    return previousValue
  }, [])
}

const { settings } = useSettings()
onMounted(() => {
  selectedMenuEntries.value = getPreselected(settings.value.menu)
  simpleMenu.value = createSimpleMenu(settings.value.menu)
})
</script>
