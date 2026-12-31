<template>
  <!-- a disabled button takes no pointer events, so the span carries the tooltip -->
  <span class="offline-lock" data-testid="offline-lock">
    <slot :is-offline="isOffline" />
    <VTooltip v-if="isOffline" activator="parent" location="top">
      {{ text }}
    </VTooltip>
  </span>
</template>

<script lang="ts" setup>
import useOfflineText from '~/composables/useOfflineText'
import useOnlineState from '~/composables/useOnlineState'

// Wraps an action that writes: the slot gets isOffline to disable it, and the wrapper tells why on hover.
const { isOffline } = useOnlineState()
const text = useOfflineText()
</script>

<style lang="scss" scoped>
.offline-lock {
  display: inline-flex;
}
</style>
