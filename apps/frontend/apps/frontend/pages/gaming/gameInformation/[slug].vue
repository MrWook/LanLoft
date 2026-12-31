<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="games" :title="data?.name">
        <template #prepend>
          <ButtonBack to="/gaming/gameInformation" />
        </template>
      </LayoutWidgetPageHeader>
    </VCol>
    <VCol cols="12" :lg="viewSize">
      <LayoutWidget :enable-header="false" variant="text">
        <template #widget-content>
          <!-- the name is the title of the page, the "# name" new entries start with is not repeated below it -->
          <MarkdownView v-model="content" :title="data?.name" />
        </template>
      </LayoutWidget>
    </VCol>
    <VCol
      v-if="$gameInformation.isAllowedToUpdate.value"
      cols="12"
      :lg="viewSize"
      data-testid="template-markdown-update"
    >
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
  </VRow>
</template>

<script lang="ts" setup>
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import MarkdownView from '~/components/common/MarkdownView.vue'
import FormTextArea from '~/components/common/form/FormTextArea.vue'
import ButtonBack from '~/components/common/buttons/ButtonBack.vue'
import useSettings from '~/composables/useSettings'

const $i18n = useI18n()
const route = useRoute()
const slug = route.params.slug as string

const $gameInformation = useGameInformation()
const { settings } = useSettings()

const { data } = await useAsyncData(`game-details-${slug}`, async () => {
  return await $gameInformation.apiDetail(slug, settings.value.config.language)
})
// e.g. the old url of a renamed game, fatal so it shows the error page on client side navigation as well
if (!data.value) {
  throw createError({ statusCode: 404, fatal: true })
}

useHead({
  title: computed(() => {
    return data.value?.name
      ? `${data.value.name} - ${$i18n.t('menu.gaming.gameInformation')}`
      : $i18n.t('menu.gaming.gameInformation')
  }),
})

const viewSize = computed(() => {
  return $gameInformation.isAllowedToUpdate.value ? 6 : 12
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

const onSave = async () => {
  if (id.value) {
    await $gameInformation.apiUpdateContent(id.value, content.value)
  }
}
</script>
