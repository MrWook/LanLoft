<template>
  <ClientOnly>
    <VueCal
      ref="vuecal"
      small
      :time-from="0 * 60"
      :time-to="24 * 60"
      hide-view-selector
      hide-title-bar
      :hide-weekdays="[1, 2, 3]"
      :disable-views="['years', 'year', 'month', 'day']"
      :events="events"
      events-count-on-year-view
      events-on-month-view="short"
      :snap-to-time="15"
      :drag-to-create-event="false"
      :cell-click-hold="false"
    >
      <template #event="{ event }">
        <FormTimetableEventMenu
          :event="event"
          @edit="onEdit"
          @delete="onDelete"
        />
      </template>
    </VueCal>
  </ClientOnly>
</template>

<script lang="ts" setup>
// @ts-expect-error
import VueCal from 'vue-cal'
import 'vue-cal/dist/vuecal.css'
import FormTimetableEventMenu from '~/components/pages/gaming/timetable/formTimetable/FormTimetableEventMenu.vue'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'

interface Props {
  start: Date | null
  end: Date | null
  events: TimetableEvent[]
}

defineProps<Props>()

const $emit = defineEmits(['edit', 'delete'])

const onEdit = (timeTableEvent: TimetableEvent) => {
  $emit('edit', timeTableEvent)
}

const onDelete = (timeTableEvent: TimetableEvent) => {
  $emit('delete', timeTableEvent)
}
</script>
<style>
.vuecal__event {
  cursor: pointer;
}

.vuecal__cell--selected {
  background-color: transparent;
}

.vuecal-event-active {
  background-color: #388e3c;
  color: #f2f5f4;
}
.vuecal-event-upcoming {
  background-color: #1976d2;
  color: #f2f5f4;
}
.vuecal-event-passed {
  background-color: #888;
  opacity: 0.8;
  color: #f2f5f4;
}
</style>
