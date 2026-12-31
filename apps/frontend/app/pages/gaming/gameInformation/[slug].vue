<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="games" :title="data?.name">
        <template #prepend>
          <ButtonBack to="/gaming/gameInformation" />
        </template>
        <template #actions>
          <!-- the downloads page searches by the name of the games list, which the guide's own name need not match -->
          <VBtn
            v-if="downloadsGameName"
            :to="`/general/downloads?game=${encodeURIComponent(downloadsGameName)}`"
            :prepend-icon="mdiDownload"
            variant="text"
            data-testid="game-downloads-link"
          >
            {{ $t('pages.games.guide.downloads') }}
          </VBtn>
          <GameFollowToggle v-if="data" :eti-id="data.etiId" />
        </template>
      </LayoutWidgetPageHeader>
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="retryLoad" />
    </VCol>
    <template v-else>
      <!-- on a phone the editor comes first, so an editor does not scroll past the whole preview to reach it -->
      <VCol cols="12" :lg="viewSize" class="order-2 order-lg-0">
        <LayoutWidget :enable-header="false" variant="text">
          <template #widget-content>
            <!-- the name is the title of the page, the "# name" new entries start with is not repeated below it -->
            <MarkdownView
              v-if="hasGuideText"
              v-model="content"
              :title="data?.name"
            />
            <p
              v-else
              class="text-medium-emphasis"
              data-testid="game-guide-empty"
            >
              {{ $t('pages.games.guide.empty') }}
            </p>
          </template>
        </LayoutWidget>
      </VCol>
      <VCol
        v-if="$gameInformation.isAllowedToUpdate.value"
        cols="12"
        :lg="viewSize"
        class="order-1 order-lg-0"
        data-testid="template-markdown-update"
      >
        <LayoutWidgetForm
          :title="$t('pages.games.guide.edit')"
          :btn-secondary-show="false"
          :enable-content-actions="true"
          :is-loading="isSaving"
          @primary="onSave"
        >
          <!-- as tall as its content, so it does not scroll inside itself next to the long preview -->
          <FormTextArea
            v-model="content"
            auto-grow
            :hint="$t('pages.games.guide.titleHint', { name: data?.name })"
            persistent-hint
          />
        </LayoutWidgetForm>
      </VCol>
    </template>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiDownload } from '@mdi/js'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import MarkdownView from '~/components/common/MarkdownView.vue'
import FormTextArea from '~/components/common/form/FormTextArea.vue'
import GameFollowToggle from '~/components/pages/gaming/gameInformation/GameFollowToggle.vue'
import useGameFollows from '~/composables/useGameFollows'
import ButtonBack from '~/components/common/buttons/ButtonBack.vue'
import useSettings from '~/composables/useSettings'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import markdownFactory from '~/utils/markdownFactory'
import { withoutTitle } from '~/utils/markdownHeadings'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
const route = useRoute()
const slug = route.params.slug as string

const $gameInformation = useGameInformation()
const { settings } = useSettings()

const $gameFollows = useGameFollows()
// The catalog of the games list names the game that the guide's ETI ID belongs to, as the follow toggle reads it.
const downloadsGameName = computed(() =>
  $gameFollows.gameNameOf(data.value?.etiId ?? null),
)
onMounted(() => {
  Promise.all([$gameFollows.load(), $gameFollows.loadCatalog()]).catch(
    (error: unknown) => {
      console.error(error)
    },
  )
})

// Only a game the server doesn't know is a 404 (e.g. the old url of a renamed game). Any other failure, e.g. the server
// not reachable, shows the failed load with a retry, not a "page not found" that would send the attendee elsewhere.
const firstLoad = { isGone: false }
const { data, refresh } = await useAsyncData(
  `game-details-${slug}`,
  async () => {
    return await $gameInformation.apiDetail(
      slug,
      settings.value.config.language,
      (code) => {
        firstLoad.isGone = code === 'notFound'
        return firstLoad.isGone
      },
    )
  },
)
// fatal, so it shows the error page on client side navigation as well
if (!data.value && firstLoad.isGone) {
  throw createError({ status: 404, fatal: true })
}
const isLoadFailed = useLoadFailed(data)
const retryLoad = async () => {
  await refresh()
  if (!data.value && firstLoad.isGone) {
    showError(createError({ status: 404, fatal: true }))
  }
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
// the content as the server has it, to tell whether the editor holds changes that leaving would lose
const savedContent = ref('')
const id = ref<number | null>(null)
// the version the editor's text is based on; the server refuses a save over a content that changed since
const version = ref(0)

watch(
  data,
  (newValue) => {
    if (newValue) {
      content.value = newValue.content
      savedContent.value = newValue.content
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
  // what was sent is saved, the editor may have typed on meanwhile
  const sentContent = content.value
  try {
    const saved = await $gameInformation.apiUpdateContent(id.value, {
      content: sentContent,
      version: version.value,
    })
    if (saved) {
      version.value = saved.version
      savedContent.value = sentContent
    }
  } finally {
    isSaving.value = false
  }
}

// A guide of only its "# name" line, the start of a new one, renders to nothing below the header, so attendees get a
// line that there is no guide yet instead of an empty card. The preview shows it too, as it is what they will see.
const $config = useRuntimeConfig()
const markdownParser = computed(() => markdownFactory($config.public.apiUrl))
const hasGuideText = computed(() => {
  const html = markdownParser.value(content.value)
  const body = data.value?.name ? withoutTitle(html, data.value.name) : html
  return body.trim() !== ''
})

// Leaving with unsaved edits asks first. A reload or a closed tab skips the router, so the browser asks with its own
// text there.
const hasUnsavedEdits = computed(
  () =>
    $gameInformation.isAllowedToUpdate.value &&
    content.value !== savedContent.value,
)
onBeforeRouteLeave(
  () =>
    !hasUnsavedEdits.value ||
    window.confirm($i18n.t('pages.games.guide.leaveConfirm')),
)
useEventListener('beforeunload', (event: BeforeUnloadEvent) => {
  if (hasUnsavedEdits.value) {
    event.preventDefault()
  }
})
</script>
