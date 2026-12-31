<template>
  <VNavigationDrawer
    v-model="isDrawerOpen"
    class="layout-sidebar"
    data-testid="layout-sidebar"
  >
    <VList :items="items" color="primary" />
    <template #append>
      <div class="sidebar-footer text-caption text-medium-emphasis">
        © {{ new Date().getFullYear() }} {{ author }}
      </div>
    </template>
  </VNavigationDrawer>
</template>

<script lang="ts" setup>
import { mdiHome } from '@mdi/js'
import pkg from '~~/package.json'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { MenuRoutes } from '~/composables/useSettings'

interface Props {
  modelValue?: boolean
  menu?: MenuRoutes[]
}

const props = defineProps<Props>()
const isDrawerOpen = useModelWrapper<boolean>(props)
const { author } = pkg

const $i18n = useI18n()
// Every page in view at once: a group becomes a heading over its pages, instead
// of a collapsed group that hides them and indents them until their names are cut off
const items = computed(() => {
  const home = {
    title: $i18n.t('home'),
    // exact, as every path starts with /
    props: { to: '/', exact: true, prependIcon: mdiHome },
  }
  const sections = (props.menu ?? []).flatMap((entry) => {
    if (!entry.children) {
      return [{ title: entry.title, props: entry.props }]
    }
    return [
      { type: 'subheader', title: entry.title },
      ...entry.children.map((child) => ({
        title: child.title,
        props: child.props,
      })),
    ]
  })
  return [home, ...sections]
})
</script>

<style lang="scss" scoped>
.sidebar-footer {
  padding: 12px 16px;
}
</style>
