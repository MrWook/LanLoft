<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidget :title="$t('menu.gaming.timetable')">
        <template v-if="$timetable.isAllowedToAdd.value" #widget-header-action>
          <VBtn data-testid="dialog-open-add" @click="openAdd">
            <VIcon>mdi-plus</VIcon>
            <span>{{ $t('add') }}</span>
          </VBtn>
        </template>
        <template #widget-content>
          <FormTimetable
            :start="start"
            :end="end"
            :events="events"
            @edit="onEditEvent"
            @delete="onDelete"
          />
        </template>
      </LayoutWidget>
    </VCol>
    <DialogTimetableEvent
      v-if="$timetable.isAllowedToAdd || $timetable.isAllowedToUpdate"
      v-model="isDialogEditAddOpen"
      :data="editData!"
      @save="onAdded"
      @edit="onEdited"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import FormTimetable from '~/components/pages/gaming/timetable/formTimetable/FormTimetable.vue'
import { useI18n } from 'vue-i18n'
import { isAfter, isBefore } from 'date-fns'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useSettings from '~/composables/useSettings'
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

const { settings } = useSettings()

const start = computed(() => {
  return settings.value.config.lanPartyStart
})
const end = computed(() => {
  return settings.value.config.lanPartyEnd
})
const $timetable = useTimetable()

const events = ref<TimetableEvent[]>([])
const setEventColor = (eventStart: Date, eventEnd: Date) => {
  const currentDate = new Date()
  let color = 'vuecal-event-upcoming'
  if (isAfter(currentDate, eventStart) && isBefore(currentDate, eventEnd)) {
    color = 'vuecal-event-active'
  }
  if (isAfter(currentDate, eventEnd)) {
    color = 'vuecal-event-passed'
  }
  return color
}

const parseBackendEventToVueCal = (entry: TimetableEntry): TimetableEvent => {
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
    class: setEventColor(eventStart, eventEnd),
  }
}

const { data, refresh } = await useAsyncData('timetable', async () => {
  return await $timetable.apiList()
})
const poll = useTimeoutPoll(refresh, pollInterval)
poll.resume()
watch(
  data,
  (newData) => {
    if (!newData || newData.length === 0) {
      return
    }
    events.value = newData.map(parseBackendEventToVueCal)
  },
  { immediate: true, deep: true },
)

const { openEditAddDialog, openAdd, isDialogEditAddOpen, editData } =
  useEditAddDialog<TimetableEntry>()

const onAdded = (newEvent: TimetableEntry) => {
  events.value.push(parseBackendEventToVueCal(newEvent))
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
