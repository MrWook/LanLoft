<template>
  <div
    class="screen-now-next"
    :class="{ 'screen-now-next--several': shown.length > 1 }"
  >
    <section v-if="shown.length" class="screen-slot" data-testid="screen-now">
      <h2 class="screen-slot__label screen-slot__label--now">
        {{ $t('pages.screen.now') }}
      </h2>
      <div
        v-for="entry in shown"
        :key="entryKey(entry)"
        class="screen-slot__entry"
        data-testid="screen-now-entry"
      >
        <p class="screen-slot__time arena-numerals">{{ timeRange(entry) }}</p>
        <p class="screen-slot__title">
          <VIcon
            v-if="entry.kind === 'tournament'"
            :icon="mdiTrophy"
            class="screen-slot__trophy"
            data-testid="screen-tournament"
            :aria-label="$t('pages.timetable.tournament')"
            role="img"
          />
          {{ entry.title }}
        </p>
        <p v-if="description(entry)" class="screen-slot__details">
          {{ description(entry) }}
        </p>
        <!-- the players who still have to check in look for this -->
        <p
          v-if="entry.kind === 'tournament' && entry.checkInOpen"
          class="screen-slot__check-in"
        >
          {{ $t('pages.timetable.checkInOpen') }}
        </p>
      </div>
      <p
        v-if="hidden > 0"
        class="screen-slot__more"
        data-testid="screen-now-more"
      >
        {{ $t('pages.screen.more', { n: hidden }) }}
      </p>
    </section>
    <section v-if="next" class="screen-slot" data-testid="screen-next">
      <h2 class="screen-slot__label">{{ $t('pages.screen.next') }}</h2>
      <p class="screen-slot__time arena-numerals">{{ timeRange(next) }}</p>
      <p class="screen-slot__title">
        <VIcon
          v-if="next.kind === 'tournament'"
          :icon="mdiTrophy"
          class="screen-slot__trophy"
          data-testid="screen-tournament"
          :aria-label="$t('pages.timetable.tournament')"
          role="img"
        />
        {{ next.title }}
      </p>
      <p v-if="description(next)" class="screen-slot__details">
        {{ description(next) }}
      </p>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { mdiTrophy } from '@mdi/js'
import type { TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import useTimeZone from '~/composables/useTimeZone'
import formatScreenTimeRange from '~/utils/formatScreenTimeRange'

interface Props {
  running: readonly TimetableEntry[]
  next: TimetableEntry | null
  // the screen's clock, a time of another day gets its day
  now: Date
}

const props = defineProps<Props>()

// more than this would run off the screen, the hall learns how many more there are instead
const maxRunning = 3
const shown = computed(() => props.running.slice(0, maxRunning))
const hidden = computed(() => props.running.length - shown.value.length)

const { inTimeZone } = useTimeZone()
const { d } = useI18n()
// with the day when it is not today's, e.g. a night that runs past midnight or a "next" of tomorrow morning
// a tournament has a start and no end, so its start goes alone
const timeRange = (entry: TimetableEntry) =>
  formatScreenTimeRange({
    start: entry.start,
    end: entry.kind === 'entry' ? entry.end : undefined,
    now: props.now,
    inTimeZone: inTimeZone.value,
    weekday: (date) => d(date, 'weekDayShort'),
  })

// an entry and a tournament can share their id
const entryKey = (entry: TimetableEntry) =>
  entry.kind === 'entry'
    ? `entry-${String(entry.id)}`
    : `tournament-${String(entry.tournamentId)}`

// the details of an entry, the game of a tournament
const description = (entry: TimetableEntry) =>
  entry.kind === 'entry' ? entry.details : (entry.gameName ?? '')
</script>

<style lang="scss" scoped>
.screen-now-next {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 5vh;
  height: 100%;
}

.screen-slot__entry + .screen-slot__entry {
  margin-top: 3vh;
}

.screen-slot__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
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
  font-size: max(2rem, min(5vw, 8.9vh));
  line-height: 1.1;
}

.screen-slot__title {
  margin: 0;
  font-size: max(2rem, min(5.5vw, 9.8vh));
  font-weight: 700;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.screen-slot__details {
  margin: 0.5vh 0 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
  white-space: pre-line;
}

.screen-slot__trophy {
  margin-right: 0.25em;
  font-size: 0.8em;
  vertical-align: baseline;
}

.screen-slot__check-in {
  margin: 0.5vh 0 0;
  color: rgb(var(--v-theme-primary));
  font-size: max(1rem, min(2vw, 3.6vh));
  font-weight: 600;
}

.screen-slot__more {
  margin: 2vh 0 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
}

// several running entries share the height one entry fills alone
.screen-now-next--several {
  .screen-slot__time {
    font-size: max(1.25rem, min(3vw, 5.3vh));
  }

  .screen-slot__title {
    font-size: max(1.25rem, min(3.5vw, 6.2vh));
  }

  .screen-slot__details {
    font-size: max(0.875rem, min(1.5vw, 2.7vh));
  }
}
</style>
