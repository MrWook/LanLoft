<template>
  <VRow>
    <VCol cols="12" :lg="viewSize">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <MarkdownView v-model="content" />
        </template>
      </LayoutWidget>
    </VCol>
    <VCol
      v-if="$markup.isAllowedToUpdate"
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
import useMarkup from '~/composables/pages/general/useMarkup'
import MarkdownView from '~/components/common/MarkdownView.vue'
import FormTextArea from '~/components/common/form/FormTextArea.vue'
import useSettings from '~/composables/useSettings'
import pollInterval from '~/utils/pollInterval'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.faq'),
})
const markupName = 'faq'
const $markup = useMarkup()
const { data, refresh } = await useAsyncData('faq-details', async () => {
  return await $markup.apiDetail(markupName)
})
const poll = useTimeoutPoll(refresh, pollInterval)
poll.resume()

const viewSize = computed(() => {
  return $markup.isAllowedToUpdate.value ? 6 : 12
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
