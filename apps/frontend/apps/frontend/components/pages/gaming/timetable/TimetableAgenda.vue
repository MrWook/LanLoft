<template>
  <!-- the timetable as a list, for screens too narrow for a column per day -->
  <div class="timetable-agenda" data-testid="timetable-agenda">
    <section
      v-for="day in days"
      :key="day.key"
      class="agenda-day"
      data-testid="timetable-agenda-day"
    >
      <h2 class="agenda-day__title">{{ $d(day.date, 'dayHeading') }}</h2>
      <template v-for="(event, index) in day.events" :key="event.id">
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
import { format } from 'date-fns'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import TimetableAgendaEntry from '~/components/pages/gaming/timetable/TimetableAgendaEntry.vue'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  events: TimetableEvent[]
}

const props = defineProps<Props>()

defineEmits<{
  edit: [event: TimetableEvent]
  delete: [event: TimetableEvent]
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
</script>

<style lang="scss" scoped>
.timetable-agenda {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.agenda-day__title {
  margin-bottom: 12px;
  font-size: 1rem;
  font-weight: 600;
}
</style>
