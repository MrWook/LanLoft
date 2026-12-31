<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="timetable"
        :title="$t('menu.general.timetable')"
        :allowed="$timetable.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>
    <VCol cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <TimetableSubscribe />
          <!-- a first load that failed is no empty timetable -->
          <LoadFailed v-if="isLoadFailed" :on-retry="refresh" />
          <template v-else>
            <TimetableLegend />
            <!-- by CSS instead of useDisplay, so the server renders the one that fits as well -->
            <div class="d-none d-md-block" data-testid="timetable-calendar">
              <FormTimetable
                :events="shownEvents"
                :now="now"
                @edit="onEditEvent"
                @delete="onDelete"
                @remind="onRemind"
              />
            </div>
            <!-- a wrapper of its own, the display of the list's root would override d-md-none -->
            <div class="d-md-none" data-testid="timetable-list">
              <TimetableAgenda
                :events="shownEvents"
                @edit="onEditEvent"
                @delete="onDelete"
                @remind="onRemind"
              />
            </div>
          </template>
        </template>
      </LayoutWidget>
    </VCol>
    <DialogTimetableEvent
      v-if="
        $timetable.isAllowedToAdd.value || $timetable.isAllowedToUpdate.value
      "
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="onAdded"
      @edit="onEdited"
      @changed="refresh"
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
import LoadFailed from '~/components/common/LoadFailed.vue'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import TimetableLegend from '~/components/pages/gaming/timetable/TimetableLegend.vue'
import TimetableSubscribe from '~/components/pages/gaming/timetable/TimetableSubscribe.vue'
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
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import pollInterval from '~/utils/pollInterval'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useHighlight from '~/composables/utils/useHighlight'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.timetable'),
})

const $timetable = useTimetable()

const events = ref<TimetableEvent[]>([])
const parseBackendEventToCalendar = (
  entry: TimetableActivity,
): TimetableEvent => {
  return toTimetableEvent(entry, {
    editable: $timetable.isAllowedToUpdate.value,
    deletable: $timetable.isAllowedToDelete.value,
  })
}

const { data, refresh } = await useAsyncData('timetable', async () => {
  return await $timetable.apiList()
})
useLiveUpdates(LiveUpdateTopic.TIMETABLE, refresh)
const isLoadFailed = useLoadFailed(data)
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
// The calendar renders in the browser only, so the link waits for the mount, or it would find the hidden list alone.
const isMounted = ref(false)
onMounted(() => {
  isMounted.value = true
})
const { highlightedId } = useHighlight(
  computed(() => isMounted.value && Boolean(data.value)),
)
// The status follows the clock, so an event moves on from upcoming to running without a reload
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const shownEvents = computed(() => {
  return events.value.map((event) => {
    const withStatus = withTimetableEventStatus(event, now.value)
    return {
      ...withStatus,
      // a reminder is sent before the start, so only an event that has not started gets a bell
      remindable:
        $timetable.isAllowedToRemind.value && withStatus.status === 'upcoming',
      reminded: $timetable.reminders.value.has(event.id),
      highlighted: String(event.id) === highlightedId.value,
    }
  })
})

// the reminders load in the browser only: with the permission known during SSR the bells render unreminded and flip once
// they are loaded; the permission may also arrive after the page is mounted
onMounted($timetable.loadReminders)
watch($timetable.isAllowedToRemind, () => $timetable.loadReminders())
const onRemind = async (event: TimetableEvent) => {
  await $timetable.toggleReminder(event.id)
}

const { openEditAddDialog, openAdd, isDialogEditAddOpen, editData } =
  useEditAddDialog<TimetableActivity>()

const onAdded = (newEvent: TimetableActivity) => {
  events.value.push(parseBackendEventToCalendar(newEvent))
}

const onEdited = (event: TimetableActivity) => {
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
    kind: 'entry',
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
