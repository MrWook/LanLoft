<template>
  <!-- a switch, so the name stays the same and aria-pressed tells whether it is on -->
  <VBtn
    icon
    :aria-label="$t('pages.announcements.sound')"
    :aria-pressed="$sound.isEnabled.value"
    data-testid="announcement-sound"
    @click="$sound.toggle()"
  >
    <VIcon :icon="$sound.isEnabled.value ? mdiVolumeHigh : mdiVolumeOff" />
    <VTooltip activator="parent" location="bottom">
      {{ $t('pages.announcements.sound') }}
    </VTooltip>
  </VBtn>
</template>

<script lang="ts" setup>
import { mdiVolumeHigh, mdiVolumeOff } from '@mdi/js'
import useAnnouncementSound from '~/composables/utils/useAnnouncementSound'

const $sound = useAnnouncementSound()
</script>
