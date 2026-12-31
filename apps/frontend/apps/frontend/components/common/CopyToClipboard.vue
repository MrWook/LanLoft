<template>
  <VBtn
    v-if="isSupported"
    icon
    density="comfortable"
    size="small"
    variant="text"
    :aria-label="$t('copyToClipboard')"
    data-testid="copy-to-clipboard"
    @click="copy(String(model))"
  >
    <VIcon :icon="mdiContentCopy" />
  </VBtn>
</template>

<script lang="ts" setup>
import { mdiContentCopy } from '@mdi/js'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { useClipboard } from '@vueuse/core'

interface Props {
  modelValue?: string | number
}

const props = defineProps<Props>()
const model = useModelWrapper<string>(props)

const { copy, isSupported } = useClipboard({ source: model })
</script>
