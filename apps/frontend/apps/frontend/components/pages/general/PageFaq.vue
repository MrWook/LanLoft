<template>
  <VRow>
    <VCol cols="12" :lg="viewSize">
      <LayoutWidget :enable-header="false" variant="text">
        <template #widget-content>
          <ButtonShowMore
            v-if="isPreview"
            :to="showMoreLink"
            :title="$t('menu.general.faq')"
            class="position-absolute right-0 mr-4"
          />
          <MarkdownView v-model="content" :max-height="useMaxHeight" />
        </template>
      </LayoutWidget>
    </VCol>
    <VCol
      v-if="$markup.isAllowedToUpdate.value && !isPreview"
      cols="12"
      lg="6"
      data-testid="template-markdown-update"
    >
      <LayoutWidgetForm
        :title="$t(`pages.markdown.update`)"
        :btn-secondary-show="false"
        :enable-content-actions="true"
        @primary="onSave"
      >
        <FormTextArea v-model="content" />
      </LayoutWidgetForm>
    </VCol>
  </VRow>
</template>
<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import useMarkup from '~/composables/pages/general/useMarkup'
import MarkdownView from '~/components/common/MarkdownView.vue'
import ButtonShowMore from '~/components/common/buttons/ButtonShowMore.vue'
import useSettings from '~/composables/useSettings'
import pollInterval from '~/utils/pollInterval'

// Only rendered for admins, async so that the editor stays out of the bundle of everyone else
const FormTextArea = defineAsyncComponent(
  () => import('~/components/common/form/FormTextArea.vue'),
)

interface Props {
  isPreview?: boolean
  showMoreLink?: string
  disableCta?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isPreview: false,
  showMoreLink: '',
  disableCta: false,
})

const useMaxHeight = computed(() => {
  return props.isPreview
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

const viewSize = computed(() => {
  return $markup.isAllowedToUpdate.value && !props.isPreview ? 6 : 12
})

const content = ref('')
const id = ref<number | null>(null)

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
