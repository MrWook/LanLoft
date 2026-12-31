<template>
  <VRow class="widget-page-list">
    <template v-for="entry in data">
      <template v-if="entry.fullSize">
        <VCol :key="`${entry.key}-fullSize`" cols="12">
          {{ entry.label }}
        </VCol>
      </template>
      <template v-else-if="entry.value">
        <VCol :key="`${entry.key}-key`" md="5" cols="12" class="info-key">
          <b>{{ entry.label }}:</b>
        </VCol>
        <VCol :key="`${entry.key}-value`" md="7" cols="12" class="info-value">
          {{ entry.value }}
          <CopyToClipboard v-if="entry.canBeCopied" v-model="entry.value" />
        </VCol>
      </template>
    </template>
  </VRow>
</template>

<script lang="ts" setup>
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'

export interface ListData {
  key: string
  label: string
  value?: string | number
  canBeCopied?: boolean
  fullSize?: boolean
}

export interface Props {
  data: ListData[]
}

defineProps<Props>()
</script>

<style lang="scss" scoped>
.widget-page-list {
  @media (max-width: 960px) {
    .info-key {
      padding-bottom: 0;
    }

    .info-value {
      padding-top: 0;
    }
  }
}
</style>
