<template>
  <VTextarea
    v-model="model"
    v-bind="$attrs"
    data-testid="form-text-area"
    @paste="formPaste"
  />
</template>
<script lang="ts" setup>
import type { StyleValue } from 'vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import usePasteFile from '~/composables/utils/usePasteFile'

interface Props {
  modelValue?: string
  style?: StyleValue
}

const props = defineProps<Props>()
const model = useModelWrapper<string>(props)
const pasteFile = usePasteFile()

const formPaste = async ($event: ClipboardEvent) => {
  await pasteFile($event, model)
}
</script>
