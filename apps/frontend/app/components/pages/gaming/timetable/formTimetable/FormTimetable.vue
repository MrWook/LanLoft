<template>
  <div>
    <p
      v-if="events.length === 0"
      class="text-medium-emphasis"
      data-testid="timetable-calendar-empty"
    >
      {{ $t('pages.timetable.empty') }}
    </p>
    <ClientOnly>
      <VCalendar
        ref="calendar"
        type="4day"
        class="timetable-calendar"
        :start="start"
        :end="end"
        :events="events"
        :first-interval="shownHours.first"
        :interval-count="shownHours.count"
        :locale="settings.config.language"
      >
        <template #event="{ event }">
          <FormTimetableEventMenu
            :event="event"
            @edit="onEdit"
            @delete="onDelete"
            @remind="onRemind"
          />
        </template>
        <template #day-body="{ date, week }">
          <div
            v-if="nowTop"
            :class="{ first: date === week[0].date }"
            :style="{ top: nowTop }"
            class="v-current-time"
          ></div>
        </template>
      </VCalendar>
      <!-- VCalendar knows no time zone and renders in the browser only, so the server's page holds its place -->
      <template #fallback>
        <VSkeletonLoader
          type="image"
          height="480"
          data-testid="timetable-calendar-loading"
        />
      </template>
    </ClientOnly>
  </div>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import { tz } from '@date-fns/tz'
import FormTimetableEventMenu from '~/components/pages/gaming/timetable/formTimetable/FormTimetableEventMenu.vue'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import getShownHours from '~/components/pages/gaming/timetable/formTimetable/getShownHours'
import useSettings from '~/composables/useSettings'

interface Props {
  events: TimetableEvent[]
}

interface Time {
  hour: number
  minute: number
}

// the parts of VCalendar the current time line needs
interface Calendar {
  times: { now: Time }
  timeToY: (time: Time) => number | false
}

const { settings } = useSettings()

// VCalendar types start as a day string (Vuetify 4.3), so both days go in as one. A party day is held as midnight UTC
// and read in UTC, as in the device's zone a party west of Greenwich would start a day early.
const toCalendarDay = (date: Date | null) =>
  format(date ?? new Date(), 'yyyy-MM-dd', { in: tz('UTC') })
const start = computed(() => toCalendarDay(settings.value.config.lanPartyStart))
const end = computed(() => toCalendarDay(settings.value.config.lanPartyEnd))
const props = defineProps<Props>()

const $emit = defineEmits(['edit', 'delete', 'remind'])

const onEdit = (timeTableEvent: TimetableEvent) => {
  $emit('edit', timeTableEvent)
}

const onDelete = (timeTableEvent: TimetableEvent) => {
  $emit('delete', timeTableEvent)
}

const onRemind = (timeTableEvent: TimetableEvent) => {
  $emit('remind', timeTableEvent)
}

const shownHours = computed(() => {
  return getShownHours(props.events)
})

const calendar = ref<Calendar>()
// Outside the shown hours there is no place for the current time, and
// VCalendar would wrap it around to the other end of the day instead
const nowTop = computed(() => {
  if (!calendar.value) {
    return undefined
  }
  const { now } = calendar.value.times
  const minutes = now.hour * 60 + now.minute
  const { first, count } = shownHours.value
  if (minutes < first * 60 || minutes >= (first + count) * 60) {
    return undefined
  }
  return `${calendar.value.timeToY(now)}px`
})
</script>
<style>
/* VCalendar's 10px hours are too small to read */
.timetable-calendar .v-calendar-daily__interval-text {
  font-size: 12px;
}

/* the current time runs behind the events, so it does not cross their text */
.timetable-calendar .v-event-timed-container {
  z-index: 1;
}

.v-current-time {
  height: 2px;
  background-color: rgb(var(--v-theme-error));
  position: absolute;
  left: -1px;
  right: 0;
  pointer-events: none;

  &.first::before {
    content: '';
    position: absolute;
    background-color: rgb(var(--v-theme-error));
    width: 12px;
    height: 12px;
    border-radius: 50%;
    margin-top: -5px;
    margin-left: -6.5px;
  }
}
</style>
