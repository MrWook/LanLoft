<template>
  <VNavigationDrawer
    v-model="isDrawerOpen"
    fixed
    app
    class="layout-sidebar"
    data-testid="layout-sidebar"
  >
    <VList :items="menu" mandatory open-strategy="single" color="primary" />
    <VCol class="footer">
      <span class="caption">{{ author }} @ {{ new Date().getFullYear() }}</span>
    </VCol>
  </VNavigationDrawer>
</template>

<script lang="ts" setup>
import pkg from '~~/package.json'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface Props {
  modelValue?: boolean
  // TODO
  menu?: any[]
}

const props = defineProps<Props>()
const isDrawerOpen = useModelWrapper<boolean>(props)
const { author } = pkg
</script>

<style lang="scss">
.layout-sidebar {
  .footer {
    position: absolute;
    bottom: 0;
  }
}
</style>
