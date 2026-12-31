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
              {{ item }}
            </VCol>
          </VRow>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import useApiCall from '~/composables/utils/useApiCall'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.feedback'),
})
interface Feedback {
  id: string
  ip: string
  username: string
  feedback: string
  createdAt: string
}
const { data } = await useAsyncData<Feedback[]>('feedback-list', async () => {
  return await useApiCall<Feedback[]>('/admin/feedback', {
    method: 'get',
  })
})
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
