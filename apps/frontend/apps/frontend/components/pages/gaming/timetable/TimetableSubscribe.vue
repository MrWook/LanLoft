<template>
  <!-- the host is known in the browser only, the server cannot name the address the visitor reached -->
  <div v-if="url" class="timetable-subscribe" data-testid="timetable-subscribe">
    <VBtn
      :href="url"
      :prepend-icon="mdiCalendarSync"
      color="primary"
      data-testid="timetable-subscribe-link"
      size="small"
      variant="tonal"
    >
      {{ $t('pages.timetable.subscribe.link') }}
    </VBtn>
    <CopyToClipboard
      v-model="url"
      :label="$t('pages.timetable.subscribe.copy')"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiCalendarSync } from '@mdi/js'
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'

const url = ref('')

// The backend shares the origin behind the proxy, so the feed lives on the host of the page. webcal:// makes
// calendar apps subscribe instead of importing the file once.
onMounted(() => {
  url.value = `webcal://${window.location.host}/api/gaming/timetable.ics`
})
</script>

<style lang="scss" scoped>
.timetable-subscribe {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-bottom: 16px;
}
</style>
