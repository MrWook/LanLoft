<template>
  <div class="agenda-entry" data-testid="timetable-agenda-entry">
    <!-- the color of the event in the calendar, the chip names it -->
    <span
      :class="`bg-${timetableEventColors[status]}`"
      class="agenda-entry__marker"
    />
    <!-- the time above the title instead of next to it, which leaves the title room on phones -->
    <div class="agenda-entry__body">
      <div
        class="agenda-entry__time text-body-2 text-medium-emphasis"
        data-testid="timetable-agenda-time"
      >
        <span v-if="showDay">{{ $d(event.start, 'weekDayShort') }}</span>
        {{ format(event.start, 'HH:mm', { in: inTimeZone }) }} –
        {{ format(event.end, 'HH:mm', { in: inTimeZone }) }}
      </div>
      <div class="agenda-entry__headline">
        <span class="agenda-entry__title">{{ event.title }}</span>
        <!-- upcoming is the usual case, only the others are named -->
        <VChip
          v-if="status !== 'upcoming'"
          :color="timetableEventColors[status]"
          data-testid="timetable-agenda-status"
          label
          size="small"
          variant="flat"
        >
          {{ $t(`pages.timetable.legend.${status}`) }}
        </VChip>
      </div>
      <p
        v-if="event.content"
        class="agenda-entry__content text-body-2 text-medium-emphasis"
      >
        {{ event.content }}
      </p>
    </div>
    <div v-if="event.editable || event.deletable" class="agenda-entry__actions">
      <ButtonEdit v-if="event.editable" @click="$emit('edit', event)" />
      <ButtonDelete v-if="event.deletable" @click="$emit('delete', event)" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import timetableEventColors from '~/components/pages/gaming/timetable/timetableEventColors'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  event: TimetableEvent
  // the weekday in front of the time, for a list that is not grouped by day
  showDay?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showDay: false,
})

defineEmits<{
  edit: [event: TimetableEvent]
  delete: [event: TimetableEvent]
}>()

const status = computed(() => props.event.status ?? 'upcoming')
const { inTimeZone } = useTimeZone()
</script>

<style lang="scss" scoped>
.agenda-entry {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.agenda-entry__marker {
  flex: 0 0 4px;
  align-self: stretch;
  border-radius: 2px;
}

.agenda-entry__time {
  margin-bottom: 2px;
  font-variant-numeric: tabular-nums;
}

.agenda-entry__body {
  flex: 1 1 auto;
  min-width: 0;
}

.agenda-entry__headline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.agenda-entry__title {
  font-weight: 600;
}

.agenda-entry__content {
  margin: 4px 0 0;
}

.agenda-entry__actions {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
}
</style>
