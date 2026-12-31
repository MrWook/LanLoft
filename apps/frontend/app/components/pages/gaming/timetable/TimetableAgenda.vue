<template>
  <!-- the timetable as a list, for screens too narrow for a column per day -->
  <div ref="root" class="timetable-agenda" data-testid="timetable-agenda">
    <!-- On the last day the list starts days back, so the button saves the scroll. It doesn't scroll on its own, which
         would fight the scroll to a highlighted event. -->
    <VBtn
      v-if="isTodayLater"
      class="agenda-today"
      variant="tonal"
      size="small"
      :prepend-icon="mdiCalendarToday"
      data-testid="timetable-agenda-today"
      @click="scrollToToday"
    >
      {{ $t('pages.timetable.today') }}
    </VBtn>
    <section
      v-for="day in days"
      :key="day.key"
      :data-day="day.key"
      class="agenda-day"
      data-testid="timetable-agenda-day"
    >
      <h2 class="agenda-day__title">
        {{ $d(day.date, 'dayHeading') }}
        <VChip
          v-if="day.key === todayKey"
          color="primary"
          size="x-small"
          class="ml-1"
          data-testid="timetable-agenda-today-chip"
        >
          {{ $t('pages.timetable.today') }}
        </VChip>
      </h2>
      <template v-for="(event, index) in day.events" :key="event.key">
        <VDivider v-if="index > 0" class="my-3" />
        <TimetableAgendaEntry
          :event="event"
          @edit="$emit('edit', $event)"
          @delete="$emit('delete', $event)"
          @remind="$emit('remind', $event)"
        />
      </template>
    </section>
    <p v-if="days.length === 0" class="text-medium-emphasis">
      {{ $t('pages.timetable.empty') }}
    </p>
  </div>
</template>

<script lang="ts" setup>
import { mdiCalendarToday } from '@mdi/js'
import { format } from 'date-fns'
import type {
  TimetableEntryEvent,
  TimetableEvent,
} from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import TimetableAgendaEntry from '~/components/pages/gaming/timetable/TimetableAgendaEntry.vue'
import useTimeZone from '~/composables/useTimeZone'
import pollInterval from '~/utils/pollInterval'

interface Props {
  events: TimetableEvent[]
}

const props = defineProps<Props>()

defineEmits<{
  // a tournament is edited on its own page, so only an entry is edited or deleted here
  edit: [event: TimetableEntryEvent]
  delete: [event: TimetableEntryEvent]
  remind: [event: TimetableEvent]
}>()

const { inTimeZone } = useTimeZone()

interface Day {
  key: string
  date: Date
  events: TimetableEvent[]
}

// the events in order of their start, under the day they start on
const days = computed(() => {
  const sorted = [...props.events].sort(
    (eventA, eventB) => eventA.start.getTime() - eventB.start.getTime(),
  )
  return sorted.reduce<Day[]>((grouped, event) => {
    const key = format(event.start, 'yyyy-MM-dd', { in: inTimeZone.value })
    const day = grouped.at(-1)
    if (day?.key === key) {
      day.events.push(event)
    } else {
      grouped.push({ key, date: event.start, events: [event] })
    }
    return grouped
  }, [])
})

const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const todayKey = computed(() =>
  format(now.value, 'yyyy-MM-dd', { in: inTimeZone.value }),
)
const isTodayLater = computed(() =>
  days.value.slice(1).some(({ key }) => key === todayKey.value),
)
const root = useTemplateRef<HTMLElement>('root')
const scrollToToday = () => {
  root.value
    ?.querySelector(`[data-day="${todayKey.value}"]`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<style lang="scss" scoped>
.timetable-agenda {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.agenda-today {
  align-self: flex-start;
}

.agenda-day__title {
  margin-bottom: 12px;
  font-size: 1rem;
  font-weight: 600;
}
</style>
