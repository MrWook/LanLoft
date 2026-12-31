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

const $config = useRuntimeConfig()
const url = ref('')

// The feed lives where useApiCall sends its requests: the configured API URL, or the host of the page when the
// backend shares the origin behind the proxy. webcal:// makes calendar apps subscribe instead of importing the file
// once, and the URL setter refuses to switch http to it, so the address is put together by hand.
onMounted(() => {
  // eslint-disable-next-line compat/compat
  const api = new URL($config.public.apiUrl || '/', window.location.href)
  const path = api.pathname.replace(/\/$/, '')
  url.value = `webcal://${api.host}${path}/api/gaming/timetable.ics`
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
