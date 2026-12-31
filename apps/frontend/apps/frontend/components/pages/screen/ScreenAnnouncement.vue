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
        <!-- the day as well for an older one, so the hall does not take it for news of today -->
        <template v-if="!isToday">
          {{ $d(new Date(announcement.createdAt), 'weekDayShort') }}
        </template>
        {{
          format(new Date(announcement.createdAt), 'HH:mm', {
            in: inTimeZone,
          })
        }}
      </span>
    </h2>
    <p
      class="screen-announcement__message"
      :class="{
        'screen-announcement__message--long': length > LONG_MESSAGE,
        'screen-announcement__message--very-long': length > VERY_LONG_MESSAGE,
      }"
      data-testid="screen-announcement-message"
    >
      {{ announcement.message }}
    </p>
  </section>
</template>

<script lang="ts" setup>
import { format, isSameDay } from 'date-fns'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  announcement: AnnouncementEntry | null
  now: Date
}

const props = defineProps<Props>()

// The font shrinks with the length, so a long announcement fits the screen instead of running off it
const LONG_MESSAGE = 120
const VERY_LONG_MESSAGE = 300
const length = computed(() => props.announcement?.message.length ?? 0)

const { inTimeZone } = useTimeZone()
const isToday = computed(
  () =>
    props.announcement !== null &&
    isSameDay(new Date(props.announcement.createdAt), props.now, {
      in: inTimeZone.value,
    }),
)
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

.screen-announcement__message--long {
  font-size: clamp(1.5rem, 3.5vw, 5rem);
}

.screen-announcement__message--very-long {
  font-size: clamp(1.25rem, 2.4vw, 3.5rem);
  font-weight: 600;
}
</style>
