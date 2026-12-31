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
import type {
  TimetableEntryEvent,
  TimetableEvent,
} from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogTimetableEvent from '~/components/pages/gaming/timetable/DialogTimetableEvent.vue'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useTimetableLiveUpdates from '~/composables/pages/gaming/useTimetableLiveUpdates'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import type {
  TimetableActivity,
  TimetableEntry,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { isAfter } from 'date-fns'
import pollInterval from '~/utils/pollInterval'
import useHighlight from '~/composables/utils/useHighlight'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.general.timetable')),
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
// follows the starts of the tournaments and the setting that lists them as well
useTimetableLiveUpdates(refresh)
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
// The bell of each kind with its own permission and its own reminders. A reminder is sent before the start, so only
// an event that has not started gets a bell; a tournament whose check-in is open already counts as running, so it
// goes by its start, and one the organizers started early gets none, as its reminder is never sent.
const toShownEvent = (event: TimetableEvent): TimetableEvent => {
  const withStatus = withTimetableEventStatus(event, now.value)
  switch (withStatus.kind) {
    case 'entry':
      return {
        ...withStatus,
        remindable:
          $timetable.isAllowedToRemind.value &&
          withStatus.status === 'upcoming',
        reminded: $timetable.reminders.value.has(withStatus.id),
        highlighted: String(withStatus.id) === highlightedId.value,
      }
    case 'tournament':
      return {
        ...withStatus,
        remindable:
          $timetable.isAllowedToRemindTournament.value &&
          withStatus.progress === 'notStarted' &&
          isAfter(withStatus.start, now.value),
        reminded: $timetable.tournamentReminders.value.has(
          withStatus.tournamentId,
        ),
        // the search leads to the tournament's own page
        highlighted: false,
      }
    default: {
      const exhaustive: never = withStatus
      throw new Error(`Unhandled with status ${JSON.stringify(exhaustive)}`)
    }
  }
}
const shownEvents = computed(() => events.value.map(toShownEvent))

// the reminders load in the browser only: with the permission known during SSR the bells render unreminded and flip once
// they are loaded; the permission may also arrive after the page is mounted
onMounted($timetable.loadReminders)
watch(
  [$timetable.isAllowedToRemind, $timetable.isAllowedToRemindTournament],
  () => $timetable.loadReminders(),
)
const onRemind = async (event: TimetableEvent) => {
  switch (event.kind) {
    case 'entry':
      await $timetable.toggleReminder(event.id)
      return
    case 'tournament':
      await $timetable.toggleTournamentReminder(event.tournamentId)
      return
    default: {
      const exhaustive: never = event
      throw new Error(`Unhandled event ${JSON.stringify(exhaustive)}`)
    }
  }
}

const { openEditAddDialog, openAdd, isDialogEditAddOpen, editData } =
  useEditAddDialog<TimetableActivity>()

const onAdded = (newEvent: TimetableActivity) => {
  events.value.push(parseBackendEventToCalendar(newEvent))
}

const onEdited = (event: TimetableActivity) => {
  const foundEventIndex = events.value.findIndex((entry) => {
    return entry.kind === 'entry' && entry.id === event.id
  })
  // anew, so its status and color follow the new times as well
  if (foundEventIndex !== -1) {
    events.value[foundEventIndex] = parseBackendEventToCalendar(event)
  }
}
const onEditEvent = (event: TimetableEntryEvent) => {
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
  useConfirmationDialog<TimetableEntryEvent>()
const onConfirmRemove = async (event: TimetableEntryEvent) => {
  const success = await $timetable.apiDelete(event.id)
  if (success) {
    events.value = events.value.filter((entry) => {
      return entry.kind !== 'entry' || entry.id !== event.id
    })
  }
}
</script>
