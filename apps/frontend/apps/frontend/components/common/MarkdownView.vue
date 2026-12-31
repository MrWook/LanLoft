<template>
  <div
    :class="{ 'max-height': maxHeight, 'pt-1': true, 'markdown-view': true }"
    data-testid="markdown-view"
    v-html="markdownContent"
  />
</template>
<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import markdownFactory from '~/utils/markdownFactory'

interface Props {
  modelValue?: string
  maxHeight?: boolean
}

const props = defineProps<Props>()
const model = useModelWrapper<string>(props)
const $config = useRuntimeConfig()

const markdownParser = computed(() => {
  return markdownFactory($config.public.apiUrl)
})

const markdownContent = computed(() => {
  return markdownParser.value(model.value)
})
</script>

<style>
.max-height {
  height: 240px;
  overflow: hidden;
}

.markdown-view h1,
.markdown-view p {
  margin-bottom: 10px;
}
.markdown-view p {
  margin-bottom: 10px;
  margin-block-start: 1em;
  margin-block-end: 1em;
}
.markdown-view ul {
  padding-inline-start: 40px;
}
</style>
