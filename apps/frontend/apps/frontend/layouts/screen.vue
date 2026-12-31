<template>
  <!-- the hall's screen has no navigation: the page owns the whole viewport -->
  <VApp theme="dark" class="screen-layout" data-testid="screen-layout">
    <VMain class="screen-layout__main">
      <slot />
    </VMain>
  </VApp>
</template>

<script lang="ts" setup>
import useWakeLock from '~/composables/utils/useWakeLock'

// a kiosk must not go to sleep while nobody touches it
useWakeLock()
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
