<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="feedback" title="Feedback" />
    </VCol>
    <VCol v-if="data?.length" cols="12">
      <LayoutWidgetList :items="data" item-key="id">
        <template #default="{ item: row }">
          <VRow class="align-center entry">
            <VCol v-for="(item, key) in row" :key="key">
              <!-- in the time zone of the browser, which the server does not know -->
              <ClientOnly v-if="key === 'createdAt'">
                {{ $d(new Date(item), 'dateDayTime') }}
              </ClientOnly>
              <template v-else>{{ item }}</template>
            </VCol>
          </VRow>
        </template>
      </LayoutWidgetList>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import useApiCall from '~/composables/utils/useApiCall'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import type { ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import pollInterval from '~/utils/pollInterval'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.feedback'),
})
const { data, refresh } = await useAsyncData('feedback-list', async () => {
  return await useApiCall<ListFeedbackPayloadSchema>('/admin/feedback', {
    method: 'get',
  })
})
useTimeoutPoll(refresh, pollInterval)
</script>
