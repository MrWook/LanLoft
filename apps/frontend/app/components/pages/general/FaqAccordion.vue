<template>
  <div class="faq-accordion">
    <!-- eslint-disable vue/no-v-html -- sanitized by markdownFactory -->
    <div
      class="pt-1 markdown-view"
      data-testid="markdown-view"
      v-html="faq.intro"
    />
    <VExpansionPanels
      v-if="faq.sections.length"
      v-model="openQuestions"
      multiple
      variant="accordion"
      data-testid="faq-accordion"
    >
      <VExpansionPanel
        v-for="question in faq.sections"
        :key="question.id"
        :value="question.id"
      >
        <!-- a heading, so that links to a question (see the home page) and screen readers find it -->
        <h2 :id="question.id" class="faq-accordion__heading">
          <VExpansionPanelTitle>
            <span v-html="question.html" />
          </VExpansionPanelTitle>
        </h2>
        <VExpansionPanelText>
          <div class="markdown-view" v-html="question.body" />
        </VExpansionPanelText>
      </VExpansionPanel>
    </VExpansionPanels>
    <!-- eslint-enable vue/no-v-html -->
  </div>
</template>

<script lang="ts" setup>
import { markdownSections, withoutTitle } from '~/utils/markdownHeadings'

interface Props {
  // the html of the FAQ from markdownFactory
  html: string
  // the title of the page above, a first heading that only repeats it is left out
  title?: string
  // every answer starts open, e.g. in the preview next to the editor
  openAll?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  openAll: false,
})

// the questions are the second level headings, the text in front of them the intro
const faq = computed(() => {
  const html = props.title ? withoutTitle(props.html, props.title) : props.html
  return markdownSections(html, 2)
})

const openQuestions = ref<string[]>([])
// opens every question that shows up, so a question typed into the editor shows its answer right away
watch(
  () => faq.value.sections.map((question) => question.id),
  (ids, oldIds = []) => {
    if (props.openAll) {
      openQuestions.value.push(...ids.filter((id) => !oldIds.includes(id)))
    }
  },
  { immediate: true },
)

// Opens the question a link points to, e.g. from the home page or from a suggestion of the help desk, also when the
// link changes the hash of the page that is already open.
const $route = useRoute()
const openLinkedQuestion = () => {
  const linkedQuestion = decodeURIComponent($route.hash.slice(1))
  const isLinked = faq.value.sections.some(
    (question) => question.id === linkedQuestion,
  )
  if (isLinked && !openQuestions.value.includes(linkedQuestion)) {
    openQuestions.value = [...openQuestions.value, linkedQuestion]
  }
}
onMounted(openLinkedQuestion)
watch(() => $route.hash, openLinkedQuestion)
</script>

<style lang="scss" scoped>
// only a wrapper of the panel title, which brings its own size
.faq-accordion__heading {
  font-size: inherit;
  font-weight: inherit;
  scroll-margin-top: calc(var(--v-layout-top, 64px) + 16px);

  // the questions stand out from the answers
  :deep(.v-expansion-panel-title) {
    font-size: 1rem;
    font-weight: 500;
  }
}
</style>
