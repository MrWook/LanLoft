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
        :is-loading="isSaving"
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
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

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
  throw createError({ status: 404, fatal: true })
}

// A game removed or renamed meanwhile answers 404 and shows the error page, while any other failure keeps the last
// version on screen. Only the newest reload's answer is shown, as a live update and a language change can overlap.
const newestRequest = useNewestRequest()
const reload = async () => {
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
  const refusal = { isGone: false }
  const response = await newestRequest(() =>
    $gameInformation.apiDetail(slug, settings.value.config.language, (code) => {
      refusal.isGone = code === 'notFound'
      return refusal.isGone
    }),
  )
  if (response) {
    data.value = response
    return
  }
  if (refusal.isGone) {
    showError(createError({ status: 404, fatal: true }))
  }
}

// Another editor's change shows here as well. An editor keeps their own copy, so a reload never overwrites what they
// typed and did not save yet.
useLiveUpdates(LiveUpdateTopic.GAME_INFORMATION, async () => {
  if ($gameInformation.isAllowedToUpdate.value) {
    return
  }
  await reload()
})

// The content is stored per language, so another language is another text, for an editor as well: what they typed
// belongs to the language before.
watch(
  () => settings.value.config.language,
  async () => {
    await reload()
  },
)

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
// the version the editor's text is based on; the server refuses a save over a content that changed since
const version = ref(0)

watch(
  data,
  (newValue) => {
    if (newValue) {
      content.value = newValue.content
      id.value = newValue.id
      version.value = newValue.version
    }
  },
  { immediate: true },
)

// The editor skips the live refresh, so the next save goes on from the version this one answers. A refused save
// keeps the typed text, the toast asks to reload.
// A second save while the first is on its way would send the same version and get a false "changed meanwhile".
const isSaving = ref(false)
const onSave = async () => {
  if (!id.value || isSaving.value) {
    return
  }
  isSaving.value = true
  try {
    const saved = await $gameInformation.apiUpdateContent(id.value, {
      content: content.value,
      version: version.value,
    })
    if (saved) {
      version.value = saved.version
    }
  } finally {
    isSaving.value = false
  }
}
</script>
