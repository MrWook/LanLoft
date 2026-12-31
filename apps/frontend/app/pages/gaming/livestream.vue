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
            <!-- the stream's address is a setting, so the one who can set it gets the way there -->
            <VBtn
              v-if="isAllowedToEditSettings"
              to="/admin/settings?tab=general"
              :prepend-icon="mdiCog"
              variant="tonal"
              class="mt-4"
              data-testid="livestream-settings-link"
            >
              {{ $t('pages.livestream.setUp') }}
            </VBtn>
          </div>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiCog, mdiVideoOff } from '@mdi/js'
import LivestreamPlayer from '~/components/pages/gaming/livestream/LivestreamPlayer.vue'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.gaming.livestream')),
})

// the stream is a setting of /admin/settings
const { settings } = useSettings()
const { checkPermissionByRouteName } = usePermissions()
const isAllowedToEditSettings = computed(() =>
  checkPermissionByRouteName('settingsEdit'),
)
</script>
