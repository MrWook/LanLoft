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
        type="custom-daily"
        class="timetable-calendar"
        :start="start"
        :end="end"
        :max-days="partyDays.length"
        :now="nowWallClock"
        :events="calendarEvents"
        event-start="calendarStart"
        event-end="calendarEnd"
        :first-interval="shownHours.first"
        :interval-count="shownHours.count"
        :locale="settings.config.language"
        :interval-format="formatHour"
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
import FormTimetableEventMenu from '~/components/pages/gaming/timetable/formTimetable/FormTimetableEventMenu.vue'
import type {
  TimetableEntryEvent,
  TimetableEvent,
} from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import getShownHours from '~/components/pages/gaming/timetable/formTimetable/getShownHours'
import useSettings from '~/composables/useSettings'
import useTimeZone from '~/composables/useTimeZone'
import { eachPartyDay, toWallClock } from '~/utils/wallClock'

interface Props {
  events: readonly TimetableEvent[]
  // the clock of the page, so the current time line moves with the status of the events
  now?: Date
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
const { timeZone } = useTimeZone()

// The calendar shows every day of the party, however many there are. VCalendar types start as a day string (Vuetify
// 4.3), so both days go in as one. A party day is held as midnight UTC and read in UTC, as in the device's zone a party
// west of Greenwich would start a day early. A party that ends before it starts shows today.
const partyDays = computed(() => {
  const { lanPartyStart, lanPartyEnd } = settings.value.config
  const days = eachPartyDay(lanPartyStart, lanPartyEnd)
  if (days.length > 0) {
    return days
  }
  return [toWallClock(new Date(), timeZone.value).slice(0, 10)]
})
const start = computed(() => partyDays.value[0])
const end = computed(() => partyDays.value.at(-1))
const props = withDefaults(defineProps<Props>(), {
  now: () => new Date(),
})

// VCalendar knows no time zone and reads a date in the zone of the device, so it gets the wall clock of the party's
// zone instead, the one the list on a phone and the rest of the app show
const calendarEvents = computed(() =>
  props.events.map((event) => ({
    ...event,
    calendarStart: toWallClock(event.start, timeZone.value),
    calendarEnd: toWallClock(event.end, timeZone.value),
  })),
)
const nowWallClock = computed(() => toWallClock(props.now, timeZone.value))

const $emit = defineEmits<{
  // a tournament is edited on its own page, so only an entry is edited or deleted here
  edit: [event: TimetableEntryEvent]
  delete: [event: TimetableEntryEvent]
  remind: [event: TimetableEvent]
}>()

const onEdit = (timeTableEvent: TimetableEntryEvent) => {
  $emit('edit', timeTableEvent)
}

const onDelete = (timeTableEvent: TimetableEntryEvent) => {
  $emit('delete', timeTableEvent)
}

const onRemind = (timeTableEvent: TimetableEvent) => {
  $emit('remind', timeTableEvent)
}

// The hours as 15:00, like the times of the entries, rather than VCalendar's "3 PM" or "15 Uhr"
const formatHour = (timestamp: Readonly<{ time: string }>) => timestamp.time

const shownHours = computed(() => {
  return getShownHours(props.events, timeZone.value)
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
