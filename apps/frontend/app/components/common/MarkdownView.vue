<template>
  <!-- markdownFactory escapes raw html and runs the result through xss -->
  <!-- eslint-disable vue/no-v-html -->
  <div
    :class="{ 'max-height': maxHeight, 'pt-1': true, 'markdown-view': true }"
    data-testid="markdown-view"
    v-html="markdownContent"
  />
  <!-- eslint-enable vue/no-v-html -->
</template>
<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import markdownFactory from '~/utils/markdownFactory'
import { withoutTitle } from '~/utils/markdownHeadings'

interface Props {
  modelValue?: string
  maxHeight?: boolean
  // the title the page shows above, a first heading of the markdown that only repeats it is left out
  title?: string
}

const props = defineProps<Props>()
const model = useModelWrapper<string>(props)
const $config = useRuntimeConfig()

const markdownParser = computed(() => {
  return markdownFactory($config.public.apiUrl)
})

const markdownContent = computed(() => {
  const html = markdownParser.value(model.value)
  return props.title ? withoutTitle(html, props.title) : html
})
</script>

<style>
.max-height {
  height: 280px;
  overflow: hidden;
  /* fades out, so the cut off text does not look like the end */
  mask-image: linear-gradient(to bottom, #000 60%, transparent);
}

/* a heading linked to (e.g. a question of the FAQ on the home page) is not hidden below the app bar */
.markdown-view :is(h1, h2, h3, h4, h5, h6) {
  scroll-margin-top: calc(var(--v-layout-top, 64px) + 16px);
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
