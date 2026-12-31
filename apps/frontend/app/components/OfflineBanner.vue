<template>
  <VAlert
    v-if="isOffline"
    :icon="mdiWifiOff"
    type="warning"
    variant="tonal"
    density="compact"
    class="mb-4"
    role="status"
    data-testid="offline-banner"
  >
    {{ text }}
  </VAlert>
</template>

<script lang="ts" setup>
import { mdiWifiOff } from '@mdi/js'
import useOfflineText from '~/composables/useOfflineText'
import useOnlineState from '~/composables/useOnlineState'

// Tells that the page is a copy of the cache while the connection is gone; the actions that write lock themselves.
const { isOffline } = useOnlineState()
const text = useOfflineText()
</script>
