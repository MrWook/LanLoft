<template>
  <LayoutWidget
    :title="$t('pages.duty.availability.overview')"
    wrap-title
    data-testid="duty-availability-overview"
  >
    <template #widget-content>
      <div
        v-if="!helpers.length"
        class="text-center text-medium-emphasis"
        data-testid="duty-availability-none"
      >
        {{ $t('pages.duty.availability.noneEntered') }}
      </div>
      <ul v-else class="overview-list">
        <li
          v-for="helper in helpers"
          :key="helper.userId"
          class="overview-helper"
          data-testid="duty-availability-helper"
        >
          <div class="text-subtitle-1">{{ helper.displayName }}</div>
          <div
            v-if="helper.preferences"
            class="text-body-2 text-medium-emphasis overview-preferences"
            data-testid="duty-availability-helper-preferences"
          >
            {{ helper.preferences }}
          </div>
          <div
            v-if="!helper.rows.length"
            class="text-caption text-medium-emphasis"
          >
            {{ $t('pages.duty.availability.noRanges') }}
          </div>
          <div v-else class="overview-chips">
            <VChip
              v-for="(row, index) in helper.rows"
              :key="index"
              size="small"
              label
              data-testid="duty-availability-chip"
            >
              {{ dayLabel(row.day) }} {{ timeLabel(row) }}
              <template v-if="row.note">({{ row.note }})</template>
            </VChip>
          </div>
          <!-- from md up the same ranges sit on a day axis, so the gaps between helpers are easy to see -->
          <div
            v-if="helper.rows.length"
            class="overview-axis d-none d-md-block"
            data-testid="duty-availability-axis"
          >
            <div
              v-for="day in helper.days"
              :key="day.day"
              class="overview-axis__line"
            >
              <span class="text-caption overview-axis__day">
                {{ dayLabel(day.day) }}
              </span>
              <div class="overview-axis__track">
                <div
                  v-for="(row, index) in day.rows"
                  :key="index"
                  class="overview-axis__bar"
                  :style="barStyle(row)"
                  :title="timeLabel(row)"
                  data-testid="duty-availability-bar"
                />
              </div>
            </div>
          </div>
        </li>
      </ul>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import useSettings from '~/composables/useSettings'
import useTimeZone from '~/composables/useTimeZone'
import {
  MINUTES_PER_DAY,
  formatMinutes,
  toRows,
  type AvailabilityRow,
} from '~/utils/dutyAvailabilityRows'
import { eachPartyDay } from '~/utils/wallClock'
import type { AllDutyAvailability } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'

interface Props {
  availability: AllDutyAvailability
}

const props = defineProps<Props>()
const $i18n = useI18n()
const { timeZone } = useTimeZone()
const { settings } = useSettings()

const entries = computed(() =>
  props.availability.map((entry) => ({
    ...entry,
    rows: toRows(entry.ranges, timeZone.value),
  })),
)

// Every helper's axis lists the same days, so a line means the same day for all of them. A day with a range outside
// the party's dates is added.
const allDays = computed(() => {
  const { lanPartyStart, lanPartyEnd } = settings.value.config
  const partyDays = Number.isNaN(lanPartyStart.getTime())
    ? []
    : eachPartyDay(lanPartyStart, lanPartyEnd)
  const rowDays = entries.value.flatMap(({ rows }) =>
    rows.map(({ day }) => day),
  )
  return [...new Set([...partyDays, ...rowDays])].sort()
})

const helpers = computed(() =>
  entries.value.map((entry) => ({
    ...entry,
    days: allDays.value.map((day) => ({
      day,
      rows: entry.rows.filter((row) => row.day === day),
    })),
  })),
)

// The days are calendar days of the party's zone, which are named in UTC like the timetable's day select.
const dayLabel = (day: string) =>
  $i18n.d(new Date(day), { key: 'weekDayShort', timeZone: 'UTC' })
const timeLabel = ({ start, end }: AvailabilityRow) =>
  `${formatMinutes(start)}–${formatMinutes(end)}`

const barStyle = ({ start, end }: AvailabilityRow) => ({
  left: `${(start / MINUTES_PER_DAY) * 100}%`,
  width: `${((end - start) / MINUTES_PER_DAY) * 100}%`,
})
</script>

<style lang="scss" scoped>
.overview-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.overview-helper {
  padding: 8px 0;

  & + & {
    border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  }
}

.overview-preferences {
  overflow-wrap: anywhere;
}

.overview-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.overview-axis {
  margin-top: 8px;
}

.overview-axis__line {
  display: grid;
  grid-template-columns: 3rem 1fr;
  gap: 8px;
  align-items: center;
  padding: 2px 0;
}

.overview-axis__track {
  position: relative;
  height: 10px;
  border-radius: 5px;
  background: rgba(var(--v-theme-on-surface), 0.08);
}

.overview-axis__bar {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 5px;
  background: rgb(var(--v-theme-primary));
}
</style>
