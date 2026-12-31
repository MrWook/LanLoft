<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="feedback" title="Feedback" />
    </VCol>
    <VCol cols="12" class="entry-row">
      <!-- no loading bar: the list is polled, it would flash on every reload -->
      <DataTableCards
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="data ?? []"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data)"
      >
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
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.feedback'),
})
const { data, refresh } = await useAsyncData('feedback-list', async () => {
  return await useApiCall<ListFeedbackPayloadSchema>('/admin/feedback', {
    method: 'get',
  })
})
useLiveUpdates(LiveUpdateTopic.FEEDBACK, refresh)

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
