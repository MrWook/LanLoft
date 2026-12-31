<template>
  <!-- the hall's screen has no navigation: the page owns the whole viewport -->
  <VApp theme="dark" class="screen-layout" data-testid="screen-layout">
    <VMain class="screen-layout__main">
      <slot />
    </VMain>
  </VApp>
</template>

<script lang="ts" setup>
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useWakeLock from '~/composables/utils/useWakeLock'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'

// a kiosk must not go to sleep while nobody touches it
useWakeLock()

// The hall's screen would keep showing the data from before a restore, so it waits for the server and reloads.
onMounted(() => {
  const unsubscribe = useNuxtApp().$liveUpdates.subscribe(
    LiveUpdateTopic.SERVER_RESTART,
    () => {
      void reloadWhenServerIsBack()
    },
  )
  onBeforeUnmount(unsubscribe)
})
</script>

<style lang="scss" scoped>
.screen-layout {
  height: 100dvh;
  overflow: hidden;
  background: rgb(var(--v-theme-background));
  color: rgb(var(--v-theme-on-background));
  cursor: none;
}

.screen-layout__main {
  height: 100dvh;
}
</style>
