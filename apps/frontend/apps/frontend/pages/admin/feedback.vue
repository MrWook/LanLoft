<template>
  <VRow class="template-list">
    <VCol cols="12">
      <LayoutWidgetPageHeader name="feedback" title="Feedback" />
    </VCol>
    <VCol v-for="row in data" :key="row.id" cols="12" class="entry-row">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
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
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import useApiCall from '~/composables/utils/useApiCall'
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

<style lang="scss" scoped>
.template-list {
  .entry-row {
    &:nth-child(even) {
      .entry {
        color: rgb(var(--v-theme-primary));
      }
    }

    &:nth-child(odd) {
      .entry {
        color: rgb(var(--v-theme-secondary));
      }
    }
  }
}
</style>
