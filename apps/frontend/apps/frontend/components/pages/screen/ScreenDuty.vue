<template>
  <div class="screen-duty">
    <section v-if="running.length" class="screen-duty__group">
      <h2 class="screen-duty__label screen-duty__label--now">
        {{ $t('pages.screen.dutyNow') }}
      </h2>
      <ul class="screen-duty__list">
        <li
          v-for="shift in running"
          :key="`${shift.title}-${shift.start}-${shift.displayName}`"
          class="screen-duty__shift"
          data-testid="screen-duty-running"
        >
          <span class="screen-duty__title">{{ shift.title }}</span>
          <span class="screen-duty__person">
            {{ shift.displayName ?? $t('pages.screen.dutyOpen') }}
          </span>
          <span class="screen-duty__time arena-numerals">
            {{ timeRange(shift) }}
          </span>
        </li>
      </ul>
    </section>
    <section v-if="next" class="screen-duty__group">
      <h2 class="screen-duty__label">{{ $t('pages.screen.dutyNext') }}</h2>
      <p class="screen-duty__shift" data-testid="screen-duty-next">
        <span class="screen-duty__title">{{ next.title }}</span>
        <span class="screen-duty__person">
          {{ next.displayName ?? $t('pages.screen.dutyOpen') }}
        </span>
        <span class="screen-duty__time arena-numerals">
          {{ timeRange(next) }}
        </span>
      </p>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import { type DutyNowEntry } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  running: DutyNowEntry[]
  next: DutyNowEntry | null
}

defineProps<Props>()

const { inTimeZone } = useTimeZone()
const timeRange = (shift: DutyNowEntry) => {
  const options = { in: inTimeZone.value }
  return `${format(new Date(shift.start), 'HH:mm', options)} – ${format(new Date(shift.end), 'HH:mm', options)}`
}
</script>

<style lang="scss" scoped>
.screen-duty {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5vh;
  height: 100%;
}

.screen-duty__label {
  margin: 0 0 2vh;
  color: rgb(var(--v-theme-dim));
  font-size: clamp(1rem, 1.8vw, 2.5rem);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-duty__label--now {
  color: rgb(var(--v-theme-error));
}

.screen-duty__list {
  display: grid;
  gap: 2vh;
  padding: 0;
  margin: 0;
  list-style: none;
}

.screen-duty__shift {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 2vw;
  margin: 0;
  font-size: clamp(1.5rem, 3.6vw, 5.5rem);
  font-weight: 700;
}

.screen-duty__title {
  min-width: 0;
  overflow-wrap: anywhere;
}

.screen-duty__person {
  color: rgb(var(--v-theme-dim));
  font-size: 0.7em;
}

.screen-duty__time {
  margin-left: auto;
  color: rgb(var(--v-theme-primary));
  font-size: 0.7em;
}
</style>
