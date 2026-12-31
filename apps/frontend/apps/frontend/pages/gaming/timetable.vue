<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="timetable"
        :title="$t('menu.gaming.timetable')"
        :allowed="$timetable.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>
    <VCol cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <TimetableLegend />
          <FormTimetable
            :events="events"
            @edit="onEditEvent"
            @delete="onDelete"
          />
        </template>
      </LayoutWidget>
    </VCol>
    <DialogTimetableEvent
      v-if="
        $timetable.isAllowedToAdd.value || $timetable.isAllowedToUpdate.value
      "
      v-model="isDialogEditAddOpen"
      :data="editData!"
      @save="onAdded"
      @edit="onEdited"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.title"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import FormTimetable from '~/components/pages/gaming/timetable/formTimetable/FormTimetable.vue'
import TimetableLegend from '~/components/pages/gaming/timetable/TimetableLegend.vue'
import timetableEventColors from '~/components/pages/gaming/timetable/timetableEventColors'
import { useI18n } from 'vue-i18n'
import { isAfter, isBefore } from 'date-fns'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogTimetableEvent from '~/components/pages/gaming/timetable/DialogTimetableEvent.vue'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import { type TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import pollInterval from '~/utils/pollInterval'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.timetable'),
})

const $timetable = useTimetable()

const events = ref<TimetableEvent[]>([])
const setEventColor = (eventStart: Date, eventEnd: Date) => {
  const currentDate = new Date()
  let color = timetableEventColors.upcoming
  if (isAfter(currentDate, eventStart) && isBefore(currentDate, eventEnd)) {
    color = timetableEventColors.running
  }
  if (isAfter(currentDate, eventEnd)) {
    color = timetableEventColors.past
  }
  return color
}
const parseBackendEventToCalendar = (entry: TimetableEntry): TimetableEvent => {
  const eventStart = new Date(entry.start)
  const eventEnd = new Date(entry.end)
  return {
    id: entry.id,
    start: eventStart,
    end: eventEnd,
    title: entry.title,
    content: entry.details ?? '',
    deletable: $timetable.isAllowedToDelete.value,
    editable: $timetable.isAllowedToUpdate.value,
    color: setEventColor(eventStart, eventEnd),
    timed: true,
  }
}

const { data, refresh } = await useAsyncData('timetable', async () => {
  return await $timetable.apiList()
})
useTimeoutPoll(refresh, pollInterval)
watch(
  data,
  (newData) => {
    // keep the shown events when a reload fails
    if (!newData) {
      return
    }
    events.value = newData.map(parseBackendEventToCalendar)
  },
  { immediate: true, deep: true },
)

const { openEditAddDialog, openAdd, isDialogEditAddOpen, editData } =
  useEditAddDialog<TimetableEntry>()

const onAdded = (newEvent: TimetableEntry) => {
  events.value.push(parseBackendEventToCalendar(newEvent))
}

const onEdited = (event: TimetableEntry) => {
  const foundEventIndex = events.value.findIndex((entry) => {
    return entry.id === event.id
  })
  if (foundEventIndex !== -1) {
    events.value[foundEventIndex].title = event.title
    events.value[foundEventIndex].content = event.details ?? ''
    events.value[foundEventIndex].start = new Date(event.start)
    events.value[foundEventIndex].end = new Date(event.end)
  }
}
const onEditEvent = (event: TimetableEvent) => {
  editData.value = {
    id: event.id,
    title: event.title,
    details: event.content,
    start: event.start.toISOString(),
    end: event.end.toISOString(),
  }
  openEditAddDialog()
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<TimetableEvent>()
const onConfirmRemove = async (event: TimetableEvent) => {
  const success = await $timetable.apiDelete(event.id)
  if (success) {
    events.value = events.value.filter((entry) => {
      return entry.id !== event.id
    })
  }
}
</script>
