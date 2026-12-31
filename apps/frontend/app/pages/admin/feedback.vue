<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="feedback" />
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
    <VCol cols="12" class="entry-row">
      <!-- no loading bar: the list is polled, it would flash on every reload -->
      <DataTableCards
        v-model:sort-by="sortBy"
        :headers="headers"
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
            :aria-label="$t('pages.feedback.markHandled')"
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
          <!-- in the time zone of the browser, which the server does not know -->
          <ClientOnly>
            <span class="text-no-wrap">
              {{ $d(new Date(item.createdAt), 'dateDayTime') }}
            </span>
          </ClientOnly>
        </template>
        <template #[`item.feedback`]="{ item }">
          <!-- sent from a textarea, so it keeps its line breaks -->
          <span class="feedback-message">{{ item.feedback }}</span>
        </template>
      </DataTableCards>
    </VCol>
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

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.feedback'),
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
const data = useLastLoaded(loaded, [])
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
const pendingIds = ref(new Set<number>())
const setHandled = async (id: number, isHandled: boolean) => {
  pendingIds.value.add(id)
  await useApiCall<HandleFeedbackPayloadSchema>(
    `/admin/feedback/${id}/handled`,
    { method: 'put', body: { isHandled } },
  )
  pendingIds.value.delete(id)
  // A failure reloads too, so the box shows the stored state again
  await refresh()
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
.feedback-message {
  white-space: pre-line;
}
</style>
