<template>
  <VBtn
    v-if="isSupported"
    rounded
    icon
    class="button-icon"
    data-testid="copy-to-clipboard"
    @click="copy(model)"
  >
    <VIcon>mdi-content-copy</VIcon>
  </VBtn>
</template>

<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { useClipboard } from '@vueuse/core'

interface Props {
  modelValue?: string | number
}

const props = defineProps<Props>()
const model = useModelWrapper<string>(props)

const { copy, isSupported } = useClipboard({ source: model })
</script>
