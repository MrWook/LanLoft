<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="livestream" />
    </VCol>
    <VCol cols="12">
      <LivestreamPlayer
        v-if="settings.config.livestreamUrl"
        :url="settings.config.livestreamUrl"
      />
      <LayoutWidget v-else :enable-header="false">
        <template #widget-content>
          <div class="text-center">
            <VIcon
              :icon="mdiVideoOff"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.livestream.noLivestream') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiVideoOff } from '@mdi/js'
import LivestreamPlayer from '~/components/pages/gaming/livestream/LivestreamPlayer.vue'
import useSettings from '~/composables/useSettings'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.livestream'),
})

// the stream is a setting of /admin/settings
const { settings } = useSettings()
</script>
