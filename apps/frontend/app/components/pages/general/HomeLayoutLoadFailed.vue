<template>
  <VAlert
    :icon="mdiCloudAlertOutline"
    type="warning"
    variant="tonal"
    density="compact"
    role="status"
    data-testid="own-layout-load-failed"
  >
    <div class="d-flex flex-wrap align-center ga-2">
      <span class="flex-grow-1">{{ $t('pages.home.layout.loadFailed') }}</span>
      <VBtn
        :loading="isRetrying"
        variant="text"
        size="small"
        data-testid="own-layout-load-failed-retry"
        @click="retryOnce"
      >
        {{ $t('fetch.retry') }}
      </VBtn>
    </div>
  </VAlert>
</template>

<script lang="ts" setup>
import { mdiCloudAlertOutline } from '@mdi/js'

// Tells the viewer that their own home layout could not be loaded, so the page shows the default order and a change
// to it is not saved until the layout arrived.
interface Props {
  // the load of the layout again, awaited so the button shows the request
  onRetry: () => Promise<unknown>
}

const props = defineProps<Props>()

const isRetrying = ref(false)
const retryOnce = async () => {
  if (isRetrying.value) {
    return
  }
  isRetrying.value = true
  try {
    await props.onRetry()
  } finally {
    isRetrying.value = false
  }
}
</script>
