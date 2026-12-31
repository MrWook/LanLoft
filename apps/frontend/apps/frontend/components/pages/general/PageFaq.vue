<template>
  <VRow>
    <template v-if="isPreview">
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="faq"
          :title="$t('menu.general.faq')"
          :show-more-link="showMoreLink"
        />
      </VCol>
      <VCol cols="12">
        <!-- only the questions, a preview of the whole text stopped in the middle of an answer -->
        <LayoutWidgetList
          v-if="questions.length"
          :items="questions"
          item-key="id"
        >
          <template #default="{ item: question }">
            <NuxtLink
              :to="`${showMoreLink}#${question.id}`"
              class="faq-question"
              data-testid="faq-question"
            >
              <!-- eslint-disable-next-line vue/no-v-html -- sanitized by markdownFactory -->
              <span v-html="question.html" />
              <VIcon :icon="mdiChevronRight" />
            </NuxtLink>
          </template>
        </LayoutWidgetList>
        <!-- without questions as headings the text is cut off and faded out instead -->
        <LayoutWidget v-else :enable-header="false">
          <template #widget-content>
            <MarkdownView v-model="content" max-height />
          </template>
        </LayoutWidget>
      </VCol>
    </template>
    <!-- visitors open the answer to their question instead of scrolling through all of them -->
    <VCol v-else-if="!$markup.isAllowedToUpdate.value" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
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
        </template>
      </LayoutWidget>
    </VCol>
    <template v-else>
      <VCol cols="12" lg="6">
        <LayoutWidget :enable-header="false" variant="text">
          <template #widget-content>
            <MarkdownView v-model="content" />
          </template>
        </LayoutWidget>
      </VCol>
      <VCol cols="12" lg="6" data-testid="template-markdown-update">
        <LayoutWidgetForm
          :title="$t(`pages.markdown.update`)"
          :btn-secondary-show="false"
          :enable-content-actions="true"
          @primary="onSave"
        >
          <!-- as tall as its content, so it does not scroll inside itself next to the long preview -->
          <FormTextArea v-model="content" auto-grow />
        </LayoutWidgetForm>
      </VCol>
    </template>
  </VRow>
</template>
<script lang="ts" setup>
import { mdiChevronRight } from '@mdi/js'
import { defineAsyncComponent } from 'vue'
import useMarkup from '~/composables/pages/general/useMarkup'
import MarkdownView from '~/components/common/MarkdownView.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import useSettings from '~/composables/useSettings'
import markdownFactory from '~/utils/markdownFactory'
import markdownHeadings, { markdownSections } from '~/utils/markdownHeadings'
import pollInterval from '~/utils/pollInterval'

// Only rendered for admins, async so that the editor stays out of the bundle of everyone else
const FormTextArea = defineAsyncComponent(
  () => import('~/components/common/form/FormTextArea.vue'),
)

interface Props {
  // shown on the home page, only the questions and without the editor
  isPreview?: boolean
  showMoreLink?: string
  // the number of questions in the preview
  maxEntries?: number
}

const props = withDefaults(defineProps<Props>(), {
  isPreview: false,
  showMoreLink: '',
  maxEntries: undefined,
})

const markupName = 'faq'
const $markup = useMarkup()
const { data, refresh } = await useAsyncData('faq-details', async () => {
  return await $markup.apiDetail(markupName)
})
const poll = useTimeoutPoll(refresh, pollInterval, { immediate: false })
// resume only in the browser, a timer started during SSR would keep polling on the server without a Nuxt context
onMounted(() => {
  if (!$markup.isAllowedToUpdate.value) {
    poll.resume()
  }
})

const content = ref('')
const id = ref<number | null>(null)

const $config = useRuntimeConfig()
const html = computed(() => {
  return markdownFactory($config.public.apiUrl)(content.value)
})
// The questions are the second level headings, below the title of the FAQ
const questions = computed(() => {
  return markdownHeadings(html.value, 2).slice(0, props.maxEntries)
})
const faq = computed(() => {
  return markdownSections(html.value, 2)
})

// the ids of the open questions, starting with the one a link points to, e.g. from the home page
const openQuestions = ref<string[]>([])
const $route = useRoute()
onMounted(() => {
  const linkedQuestion = decodeURIComponent($route.hash.slice(1))
  if (faq.value.sections.some((question) => question.id === linkedQuestion)) {
    openQuestions.value = [linkedQuestion]
  }
})

watch(
  data,
  (newValue) => {
    if (newValue) {
      content.value = newValue.content
      id.value = newValue.id
    }
  },
  { immediate: true },
)

const { settings } = useSettings()
const onSave = async () => {
  await $markup.apiUpdate(id.value!, {
    content: content.value,
    name: markupName,
    language: settings.value.config.language,
  })
}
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

.faq-question {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  color: inherit;
  text-decoration: none;

  &:hover,
  &:focus-visible {
    text-decoration: underline;
  }
}
</style>
