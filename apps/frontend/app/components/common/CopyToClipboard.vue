<template>
  <VBtn
    icon
    density="comfortable"
    size="small"
    variant="text"
    :color="copied ? 'success' : undefined"
    :aria-label="label ?? $t('copyToClipboard')"
    data-testid="copy-to-clipboard"
    @click="onCopy"
  >
    <VIcon :icon="copied ? mdiCheck : mdiContentCopy" />
  </VBtn>
</template>

<script lang="ts" setup>
import { mdiCheck, mdiContentCopy } from '@mdi/js'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useToast from '~/composables/utils/useToast'
import { useClipboard } from '@vueuse/core'

interface Props {
  modelValue?: string | number
  // the toast after copying, e.g. what was copied
  copiedMessage?: string
  // the name for screen readers, which tells several buttons next to each other apart
  label?: string
}

const props = defineProps<Props>()
const model = useModelWrapper<string | number | undefined>(props)

// The LAN is usually served over plain http, where browsers have no clipboard
// api, so legacy copies with execCommand there
const { copy, copied } = useClipboard({ legacy: true, copiedDuring: 2000 })

const toast = useToast()
const $i18n = useI18n()
const onCopy = async () => {
  await copy(String(model.value))
  toast.success(props.copiedMessage ?? $i18n.t('copiedToClipboard'))
}
</script>
