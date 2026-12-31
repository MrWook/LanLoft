<template>
  <!-- a layout item, so the header and the content move below it -->
  <VSystemBar
    v-if="user.viewAs"
    color="warning"
    :height="44"
    class="view-as-bar justify-center ga-3"
    data-testid="view-as-bar"
  >
    <VIcon :icon="mdiEyeOutline" />
    <span class="view-as-bar__text" data-testid="view-as-bar-text">
      {{ $t('layout.viewAs.bar') }}
      <strong data-testid="view-as-bar-group">{{ user.viewAs.name }}</strong>
    </span>
    <VBtn
      size="small"
      variant="flat"
      :loading="isEnding"
      data-testid="view-as-bar-exit"
      @click="exit"
    >
      {{ $t('layout.viewAs.exit') }}
    </VBtn>
  </VSystemBar>
</template>

<script lang="ts" setup>
import { mdiEyeOutline } from '@mdi/js'
import useUser from '~/composables/useUser'

const { user, endViewAs } = useUser()

const isEnding = ref(false)
const exit = async () => {
  isEnding.value = true
  await endViewAs()
  isEnding.value = false
}
</script>

<style scoped>
.view-as-bar {
  font-weight: 600;
}

.view-as-bar__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
