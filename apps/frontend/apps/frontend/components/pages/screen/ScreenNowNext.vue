<template>
  <div class="screen-now-next">
    <section v-if="running" class="screen-slot" data-testid="screen-now">
      <h2 class="screen-slot__label screen-slot__label--now">
        {{ $t('pages.screen.now') }}
      </h2>
      <p class="screen-slot__time arena-numerals">{{ timeRange(running) }}</p>
      <p class="screen-slot__title">{{ running.title }}</p>
      <p v-if="running.details" class="screen-slot__details">
        {{ running.details }}
      </p>
    </section>
    <section v-if="next" class="screen-slot" data-testid="screen-next">
      <h2 class="screen-slot__label">{{ $t('pages.screen.next') }}</h2>
      <p class="screen-slot__time arena-numerals">{{ timeRange(next) }}</p>
      <p class="screen-slot__title">{{ next.title }}</p>
      <p v-if="next.details" class="screen-slot__details">
        {{ next.details }}
      </p>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import { type TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  running: TimetableEntry | null
  next: TimetableEntry | null
}

defineProps<Props>()

const { inTimeZone } = useTimeZone()
const timeRange = (entry: TimetableEntry) => {
  const options = { in: inTimeZone.value }
  return `${format(new Date(entry.start), 'HH:mm', options)} – ${format(new Date(entry.end), 'HH:mm', options)}`
}
</script>

<style lang="scss" scoped>
.screen-now-next {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5vh;
  height: 100%;
}

.screen-slot__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: clamp(1rem, 1.8vw, 2.5rem);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-slot__label--now {
  color: rgb(var(--v-theme-error));
}

.screen-slot__time {
  margin: 0;
  color: rgb(var(--v-theme-primary));
  font-size: clamp(2rem, 5vw, 7rem);
  line-height: 1.1;
}

.screen-slot__title {
  margin: 0;
  font-size: clamp(2rem, 5.5vw, 8rem);
  font-weight: 700;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.screen-slot__details {
  margin: 0.5vh 0 0;
  color: rgb(var(--v-theme-dim));
  font-size: clamp(1rem, 2vw, 3rem);
  white-space: pre-line;
}
</style>
