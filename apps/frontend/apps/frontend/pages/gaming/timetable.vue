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
          <!-- by CSS instead of useDisplay, so the server renders the one that fits as well -->
          <div class="d-none d-md-block" data-testid="timetable-calendar">
            <FormTimetable
              :events="shownEvents"
              @edit="onEditEvent"
              @delete="onDelete"
            />
          </div>
          <!-- a wrapper of its own, the display of the list's root would override d-md-none -->
          <div class="d-md-none" data-testid="timetable-list">
            <TimetableAgenda
              :events="shownEvents"
              @edit="onEditEvent"
              @delete="onDelete"
            />
          </div>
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
import TimetableAgenda from '~/components/pages/gaming/timetable/TimetableAgenda.vue'
import toTimetableEvent, {
  withTimetableEventStatus,
} from '~/components/pages/gaming/timetable/toTimetableEvent'
import { useI18n } from 'vue-i18n'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogTimetableEvent from '~/components/pages/gaming/timetable/DialogTimetableEvent.vue'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import { type TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import pollInterval from '~/utils/pollInterval'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.gaming.timetable'),
})

const $timetable = useTimetable()

const events = ref<TimetableEvent[]>([])
const parseBackendEventToCalendar = (entry: TimetableEntry): TimetableEvent => {
  return toTimetableEvent(entry, {
    editable: $timetable.isAllowedToUpdate.value,
    deletable: $timetable.isAllowedToDelete.value,
  })
}

const { data, refresh } = await useAsyncData('timetable', async () => {
  return await $timetable.apiList()
})
useLiveUpdates(LiveUpdateTopic.TIMETABLE, refresh)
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
// The status follows the clock, so an event moves on from upcoming to running without a reload
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const shownEvents = computed(() => {
  return events.value.map((event) => withTimetableEventStatus(event, now.value))
})

const { openEditAddDialog, openAdd, isDialogEditAddOpen, editData } =
  useEditAddDialog<TimetableEntry>()

const onAdded = (newEvent: TimetableEntry) => {
  events.value.push(parseBackendEventToCalendar(newEvent))
}

const onEdited = (event: TimetableEntry) => {
  const foundEventIndex = events.value.findIndex((entry) => {
    return entry.id === event.id
  })
  // anew, so its status and color follow the new times as well
  if (foundEventIndex !== -1) {
    events.value[foundEventIndex] = parseBackendEventToCalendar(event)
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
