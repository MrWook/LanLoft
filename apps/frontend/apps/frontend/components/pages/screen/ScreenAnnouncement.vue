<template>
  <section
    v-if="announcement"
    class="screen-announcement"
    data-testid="screen-announcement"
  >
    <h2 class="screen-announcement__label">
      {{ $t('pages.screen.announcement') }}
      <span
        class="screen-announcement__time arena-numerals"
        data-testid="screen-announcement-time"
      >
        {{
          format(new Date(announcement.createdAt), 'HH:mm', { in: inTimeZone })
        }}
      </span>
    </h2>
    <p class="screen-announcement__message">{{ announcement.message }}</p>
  </section>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import { type AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  announcement: AnnouncementEntry | null
}

defineProps<Props>()

const { inTimeZone } = useTimeZone()
</script>

<style lang="scss" scoped>
.screen-announcement {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4vh;
  height: 100%;
}

.screen-announcement__label {
  display: flex;
  align-items: baseline;
  gap: 1em;
  margin: 0;
  color: rgb(var(--v-theme-announcement));
  font-size: clamp(1rem, 1.8vw, 2.5rem);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-announcement__message {
  margin: 0;
  font-size: clamp(2rem, 5.5vw, 8rem);
  font-weight: 700;
  line-height: 1.15;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
