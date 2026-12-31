<template>
  <ClientOnly>
    <VCalendar
      ref="calendar"
      type="4day"
      :start="start"
      :end="end"
      :events="events"
      :locale="settings.config.language"
    >
      <template #event="{ event }">
        <FormTimetableEventMenu
          :event="event"
          @edit="onEdit"
          @delete="onDelete"
        />
      </template>
      <template #day-body="{ date, week }">
        <div
          :class="{ first: date === week[0].date }"
          :style="{ top: nowY() }"
          class="v-current-time"
        ></div>
      </template>
    </VCalendar>
  </ClientOnly>
</template>

<script lang="ts" setup>
import FormTimetableEventMenu from '~/components/pages/gaming/timetable/formTimetable/FormTimetableEventMenu.vue'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import useSettings from '~/composables/useSettings'

interface Props {
  events: TimetableEvent[]
}

const { settings } = useSettings()

const start = computed(() => {
  return settings.value.config.lanPartyStart ?? new Date()
})
const end = computed(() => {
  return settings.value.config.lanPartyEnd ?? new Date()
})
defineProps<Props>()

const $emit = defineEmits(['edit', 'delete'])

const onEdit = (timeTableEvent: TimetableEvent) => {
  $emit('edit', timeTableEvent)
}

const onDelete = (timeTableEvent: TimetableEvent) => {
  $emit('delete', timeTableEvent)
}
const calendar = ref()
function nowY() {
  return calendar.value
    ? `${calendar.value.timeToY(calendar.value.times.now)}px`
    : '-10px'
}
</script>
<style>
.v-current-time {
  height: 2px;
  background-color: #ea4335;
  position: absolute;
  left: -1px;
  right: 0;
  pointer-events: none;

  &.first::before {
    content: '';
    position: absolute;
    background-color: #ea4335;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    margin-top: -5px;
    margin-left: -6.5px;
  }
}
</style>
