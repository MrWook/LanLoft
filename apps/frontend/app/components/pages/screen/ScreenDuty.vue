<template>
  <div class="screen-duty">
    <section v-if="running.length" class="screen-duty__group">
      <h2 class="screen-duty__label screen-duty__label--now">
        {{ $t('pages.screen.dutyNow') }}
      </h2>
      <ul class="screen-duty__list">
        <li
          v-for="shift in shown"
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
      <p
        v-if="hidden > 0"
        class="screen-duty__more"
        data-testid="screen-duty-more"
      >
        {{ $t('pages.screen.more', { n: hidden }) }}
      </p>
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
    <p
      v-if="openTickets > 0"
      class="screen-duty__help-desk"
      data-testid="screen-duty-help-desk"
    >
      {{ $t('pages.screen.helpDeskOpen', { n: openTickets }, openTickets) }}
    </p>
  </div>
</template>

<script lang="ts" setup>
import type { DutyNowEntry } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import useTimeZone from '~/composables/useTimeZone'
import formatScreenTimeRange from '~/utils/formatScreenTimeRange'

interface Props {
  running: DutyNowEntry[]
  next: DutyNowEntry | null
  // the screen's clock, a time of another day gets its day
  now: Date
  openTickets: number
}

const props = defineProps<Props>()

// more than this would run off the screen, the hall learns how many more there are instead
const maxRunning = 4
const shown = computed(() => props.running.slice(0, maxRunning))
const hidden = computed(() => props.running.length - shown.value.length)

const { inTimeZone } = useTimeZone()
const { d } = useI18n()
// with the day when it is not today's, e.g. a night that runs past midnight or a "next" of tomorrow morning
const timeRange = (shift: DutyNowEntry) =>
  formatScreenTimeRange({
    start: shift.start,
    end: shift.end,
    now: props.now,
    inTimeZone: inTimeZone.value,
    weekday: (date) => d(date, 'weekDayShort'),
  })
</script>

<style lang="scss" scoped>
.screen-duty {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 5vh;
  height: 100%;
}

.screen-duty__label {
  margin: 0 0 2vh;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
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

.screen-duty__more {
  margin: 2vh 0 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
}

.screen-duty__help-desk {
  margin: 0;
  color: rgb(var(--v-theme-error));
  font-size: max(1.25rem, min(2.6vw, 4.6vh));
  font-weight: 700;
}

.screen-duty__shift {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 2vw;
  margin: 0;
  font-size: max(1.5rem, min(3.6vw, 6.4vh));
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
