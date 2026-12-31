<template>
  <VRow>
    <template v-if="isPreview">
      <VCol cols="12">
        <LayoutWidgetPageHeader
          name="faq"
          :title="title"
          :show-more-link="showMoreLink"
        />
      </VCol>
      <VCol v-if="isLoadFailed" cols="12">
        <LoadFailed :on-retry="refresh" />
      </VCol>
      <VCol v-else cols="12">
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
            <MarkdownView v-model="content" :title="title" max-height />
          </template>
        </LayoutWidget>
      </VCol>
    </template>
    <template v-else>
      <VCol cols="12">
        <LayoutWidgetPageHeader name="faq" :title="title" />
      </VCol>
      <!-- without the FAQ the editor would have nothing to save over, so a failed load hides it too -->
      <VCol v-if="isLoadFailed" cols="12">
        <LoadFailed :on-retry="refresh" />
      </VCol>
      <!-- visitors open the answer to their question instead of scrolling through all of them,
           admins see the same next to the editor, with every answer open -->
      <VCol v-else cols="12" :lg="$markup.isAllowedToUpdate.value ? 6 : 12">
        <LayoutWidget :enable-header="false">
          <template #widget-content>
            <FaqAccordion
              :html="html"
              :title="title"
              :open-all="$markup.isAllowedToUpdate.value"
            />
          </template>
        </LayoutWidget>
      </VCol>
      <VCol
        v-if="$markup.isAllowedToUpdate.value && !isLoadFailed"
        cols="12"
        lg="6"
        class="faq-editor"
        data-testid="template-markdown-update"
      >
        <!-- the save stays at the bottom of the screen, the editor grows as long as the FAQ -->
        <LayoutWidgetForm
          :title="$t('pages.faq.edit')"
          :btn-secondary-show="false"
          :enable-content-actions="true"
          :is-loading="isSaving"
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
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import MarkdownView from '~/components/common/MarkdownView.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import FaqAccordion from '~/components/pages/general/FaqAccordion.vue'
import useSettings from '~/composables/useSettings'
import markdownFactory from '~/utils/markdownFactory'
import markdownHeadings from '~/utils/markdownHeadings'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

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
const $i18n = useI18n()
// the title above the FAQ, the "# FAQ" its text starts with is not repeated below it
const title = computed(() => $i18n.t('menu.general.faq'))
const $markup = useMarkup()
// A FAQ that is not written yet is an empty page, a request that failed is said so with a retry. The answer carries
// which it was, so the browser knows it after the server rendered the page too.
const { data, refresh } = await useAsyncData('faq-details', async () => {
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object.
  const refusal = { isNotFound: false }
  const markup = await $markup.apiDetail(markupName, (code) => {
    refusal.isNotFound = code === 'notFound'
    return refusal.isNotFound
  })
  if (markup) {
    return { status: 'found' as const, markup }
  }
  return refusal.isNotFound ? { status: 'notFound' as const } : null
})
const isLoadFailed = useLoadFailed(data)
const content = ref('')
// The text the server holds as far as this page knows, so the editor knows whether it holds changes of its own.
const savedContent = ref('')
// Not while the editor holds changes that aren't saved yet, a refresh would overwrite them. An editor without changes
// follows, e.g. a question the help desk added, so its next save doesn't go over an old version. The preview on the
// home page has no editor, so it follows every change, an admin's too.
useLiveUpdates(LiveUpdateTopic.MARKUP, async () => {
  const hasChanges =
    !props.isPreview &&
    $markup.isAllowedToUpdate.value &&
    content.value !== savedContent.value
  if (!hasChanges) {
    await refresh()
  }
})

const id = ref<number | null>(null)
// the version the editor's text is based on; the server refuses a save over a text that changed since
const version = ref(0)

const $config = useRuntimeConfig()
const html = computed(() => {
  return markdownFactory($config.public.apiUrl)(content.value)
})
// The questions are the second level headings, below the title of the FAQ
const questions = computed(() => {
  return markdownHeadings(html.value, 2).slice(0, props.maxEntries)
})

watch(
  data,
  (newValue) => {
    if (newValue?.status === 'found') {
      content.value = newValue.markup.content
      savedContent.value = newValue.markup.content
      id.value = newValue.markup.id
      version.value = newValue.markup.version
    }
  },
  { immediate: true },
)

const { settings } = useSettings()
// The editor with changes skips the live refresh, so the next save goes on from the version this one answers. A refused
// save keeps the typed text, the toast asks to reload.
// A second save while the first is on its way would send the same version and get a false "changed meanwhile".
const isSaving = ref(false)
const onSave = async () => {
  if (id.value === null || isSaving.value) {
    return
  }
  isSaving.value = true
  const savedText = content.value
  try {
    const saved = await $markup.apiUpdate(id.value, {
      content: savedText,
      name: markupName,
      language: settings.value.config.language,
      version: version.value,
    })
    if (saved) {
      version.value = saved.version
      savedContent.value = savedText
    }
  } finally {
    isSaving.value = false
  }
}
</script>

<style lang="scss" scoped>
// The card lets its actions stick, a card that clips its content would hold them at its own bottom.
.faq-editor :deep(.widget) {
  overflow: visible;
}

.faq-editor :deep([data-testid='widget-content-action']) {
  position: sticky;
  bottom: var(--v-layout-bottom, 0px);
  z-index: 1;
  border-radius: inherit;
  background: rgb(var(--v-theme-surface));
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
