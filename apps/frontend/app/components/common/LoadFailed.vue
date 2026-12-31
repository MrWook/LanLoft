<template>
  <LayoutWidget :enable-header="false">
    <template #widget-content>
      <div class="text-center" data-testid="load-failed">
        <VIcon
          :icon="mdiCloudAlertOutline"
          size="64"
          color="grey-lighten-1"
          class="mb-4"
        />
        <div class="text-h6 text-grey-lighten-1 mb-4">
          {{ $t('fetch.loadFailed') }}
        </div>
        <VBtn
          :loading="isRetrying"
          variant="tonal"
          data-testid="load-failed-retry"
          @click="retry"
        >
          {{ $t('fetch.retry') }}
        </VBtn>
      </div>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiCloudAlertOutline } from '@mdi/js'

interface Props {
  // the refresh of the failed load, awaited so the button shows the request
  onRetry: () => Promise<unknown>
}

const props = defineProps<Props>()

const isRetrying = ref(false)
const retry = async () => {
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
