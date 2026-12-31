<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="feedback" />
    </VCol>
    <VCol v-if="!isLoadFailed" cols="12">
      <LayoutWidget :title="$t('pages.feedback.summary')" wrap-title>
        <template #widget-content>
          <span data-testid="feedback-summary">
            <RatingSummary :summary="list.summary" />
          </span>
        </template>
      </LayoutWidget>
    </VCol>
    <VCol cols="12">
      <VSwitch
        v-model="isHandledShown"
        :label="$t('pages.feedback.showHandled')"
        color="primary"
        density="compact"
        hide-details
        data-testid="feedback-show-handled"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
      <!-- no loading bar: the list is polled, it would flash on every reload -->
      <!-- the message is what a phone card is about, so it is the card's title instead of its last field -->
      <DataTableCards
        v-model:sort-by="sortBy"
        :headers="headers"
        title-key="feedback"
        :items="shown"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(shown)"
      >
        <template #[`item.handledAt`]="{ item }">
          <!-- a saving box is read-only, so a second tap waits for the first -->
          <VCheckboxBtn
            v-if="isAllowedToHandle"
            :model-value="item.handledAt !== null"
            :readonly="pendingIds.has(item.id)"
            :aria-label="handleLabel(item)"
            color="success"
            data-testid="feedback-handled"
            @update:model-value="setHandled(item.id, $event === true)"
          />
          <VIcon
            v-else-if="item.handledAt !== null"
            :icon="mdiCheck"
            :aria-label="$t('pages.feedback.handled')"
            color="success"
          />
        </template>
        <template #[`item.createdAt`]="{ item }">
          <span class="text-no-wrap">
            {{ $d(new Date(item.createdAt), 'dateDayTime') }}
          </span>
        </template>
        <template #[`item.feedback`]="{ item }">
          <!-- sent from a textarea, so it keeps its line breaks -->
          <span v-if="item.feedback !== null" class="feedback-message">
            {{ item.feedback }}
          </span>
          <ul v-if="ratedScales(item).length" class="feedback-ratings">
            <li
              v-for="entry in ratedScales(item)"
              :key="entry.scale"
              :data-testid="`feedback-entry-rating-${entry.scale}`"
              :data-rating="entry.rating"
            >
              <span class="text-medium-emphasis">
                {{ $t(`feedback.scales.${entry.scale}`) }}
              </span>
              <VRating
                :model-value="entry.rating"
                :aria-label="
                  $t('pages.feedback.stars', { rating: entry.rating })
                "
                readonly
                density="compact"
                size="x-small"
                color="amber"
              />
            </li>
          </ul>
        </template>
      </DataTableCards>
    </VCol>
    <!-- a handled entry leaves the list at once while the handled ones are hidden, so a slip is undone here -->
    <VSnackbar
      v-model="isUndoOpen"
      :timeout="UNDO_TIMEOUT"
      location="bottom"
      data-testid="feedback-handled-undo-bar"
    >
      {{ $t('pages.feedback.markedHandled') }}
      <template #actions>
        <VBtn
          variant="text"
          data-testid="feedback-handled-undo"
          @click="onUndo"
        >
          {{ $t('pages.feedback.undo') }}
        </VBtn>
      </template>
    </VSnackbar>
  </VRow>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import type { DataTableHeader } from '~/types'
import useApiCall from '~/composables/utils/useApiCall'
import type { ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'
import usePermissions from '~/composables/usePermissions'
import type { HandleFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/handleFeedback.schema'
import { mdiCheck } from '@mdi/js'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import RatingSummary from '~/components/common/RatingSummary.vue'
import { FEEDBACK_SCALES } from '@repo/shared/src/api/admin/feedback/createFeedback.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.admin.feedback')),
})
const { data: loaded, refresh } = await useAsyncData(
  'feedback-list',
  async () => {
    return await useApiCall<ListFeedbackPayloadSchema>('/admin/feedback', {
      method: 'get',
    })
  },
)
// a failed reload keeps the list shown
const noAverage = { average: null, count: 0 }
const list = useLastLoaded<ListFeedbackPayloadSchema>(loaded, {
  entries: [],
  summary: {
    food: noAverage,
    network: noAverage,
    organisation: noAverage,
    overall: noAverage,
  },
})
const data = computed(() => list.value.entries)
const isLoadFailed = useLoadFailed(loaded)
useLiveUpdates(LiveUpdateTopic.FEEDBACK, refresh)

// The handled ones are hidden by default, so the list shows what still needs someone
const isHandledShown = ref(false)
const shown = computed(() =>
  isHandledShown.value
    ? data.value
    : data.value.filter((entry) => entry.handledAt === null),
)

const { checkPermissionByRouteName } = usePermissions()
const isAllowedToHandle = computed(() =>
  checkPermissionByRouteName('feedbackHandle'),
)
// The scales an attendee rated, the others stay out of the entry
const ratedScales = (entry: ListFeedbackPayloadSchema['entries'][number]) =>
  FEEDBACK_SCALES.flatMap((scale) => {
    const rating = entry.ratings[scale]
    return rating === null ? [] : [{ scale, rating }]
  })

// Every box names its entry, so a screen reader tells the rows apart; the start of the message is enough for that
const LABEL_MESSAGE_LENGTH = 40
const handleLabel = (entry: ListFeedbackPayloadSchema['entries'][number]) => {
  // a feedback with ratings only has no text, so the label says that instead
  const text = entry.feedback ?? $i18n.t('pages.feedback.ratingsOnly')
  const message =
    text.length > LABEL_MESSAGE_LENGTH
      ? `${text.slice(0, LABEL_MESSAGE_LENGTH)}…`
      : text
  return $i18n.t('pages.feedback.markHandledOf', {
    username: entry.username,
    message,
  })
}

const UNDO_TIMEOUT = 10000
const isUndoOpen = ref(false)
const lastHandledId = ref<number | null>(null)

const pendingIds = ref(new Set<number>())
const setHandled = async (id: number, isHandled: boolean) => {
  pendingIds.value.add(id)
  // The message path has no success text: the box or the undo bar shows the result, a toast would cover the bar
  const result = await useApiCall<HandleFeedbackPayloadSchema>(
    `/admin/feedback/${id}/handled`,
    { method: 'put', body: { isHandled } },
    'pages.feedback.save',
  )
  pendingIds.value.delete(id)
  if (result !== null && isHandled && !isHandledShown.value) {
    lastHandledId.value = id
    isUndoOpen.value = true
  }
  // A failure reloads too, so the box shows the stored state again
  await refresh()
}

const onUndo = async () => {
  const id = lastHandledId.value
  isUndoOpen.value = false
  if (id === null) {
    return
  }
  lastHandledId.value = null
  await setHandled(id, false)
}

// the columns next to the message get a fixed width, so the message takes the rest of the row
const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.feedback.table.createdAt'),
    key: 'createdAt',
    width: 180,
  },
  {
    title: $i18n.t('pages.feedback.table.username'),
    key: 'username',
    width: 180,
  },
  {
    title: $i18n.t('pages.feedback.table.ip'),
    key: 'ip',
    width: 140,
  },
  {
    title: $i18n.t('pages.feedback.table.handled'),
    key: 'handledAt',
    width: 110,
  },
  {
    title: $i18n.t('pages.feedback.table.feedback'),
    key: 'feedback',
  },
]
// newest first
const sortBy = ref<{ key: string; order: 'asc' | 'desc' }[]>([
  { key: 'createdAt', order: 'desc' },
])
</script>

<style lang="scss" scoped>
.feedback-ratings {
  list-style: none;
  padding: 0;

  li {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

.feedback-message {
  white-space: pre-line;
  // a long link breaks anywhere instead of widening the table
  overflow-wrap: anywhere;
}
</style>
