<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidget :title="$t('menu.gaming.timetable')">
        <template v-if="isAllowedToAdd" #widget-header-action>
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
            @delete="onDeleteEvent"
          />
        </template>
      </LayoutWidget>
    </VCol>
    <DialogTimetableEvent
      v-if="isAllowedToAdd || isAllowedToUpdate"
      v-model="isDialogTimetableEventOpen"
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
import FormTimetable from '~/components/common/form/formTimetable/FormTimetable.vue'
import { useI18n } from 'vue-i18n'
import useApiCall from '~/composables/utils/useApiCall'
import { isAfter, isBefore } from 'date-fns'
import type {
  ModelEdit,
  TimetableEvent,
} from '~/components/common/form/formTimetable/formTimetable.props'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useSettings from '~/composables/useSettings'
import usePermissions from '~/composables/usePermissions'
import DialogTimetableEvent from '~/components/pages/admin/gaming/timetable/DialogTimetableEvent.vue'
import type { TimeTablePayload } from '@repo/db/src/schema/independent/timetable'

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

const $permissions = usePermissions()
const isAllowedToUpdate = computed(() => {
  return $permissions.checkRoutePermission('/api/gaming/timetable', 'put')
})
const isAllowedToDelete = computed(() => {
  return $permissions.checkRoutePermission('/api/gaming/timetable', 'delete')
})
const isAllowedToAdd = computed(() => {
  return $permissions.checkRoutePermission('/api/gaming/timetable', 'post')
})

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

const parseBackendEventToVueCal = (
  entry: TimeTablePayload[0],
): TimetableEvent => {
  const eventStart = new Date(entry.start)
  const eventEnd = new Date(entry.end)
  return {
    id: entry.id,
    start: eventStart,
    end: eventEnd,
    title: entry.title,
    content: entry.details ?? '',
    deletable: isAllowedToDelete.value,
    editable: isAllowedToUpdate.value,
    class: setEventColor(eventStart, eventEnd),
  }
}

const { data } = await useAsyncData('timetable', async () => {
  return useApiCall<TimeTablePayload>('/gaming/timetable', {})
})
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

const isDialogTimetableEventOpen = ref(false)
const openDialogEvent = () => {
  isDialogTimetableEventOpen.value = true
}

const editData = ref<ModelEdit>()
const openAdd = () => {
  editData.value = undefined
  openDialogEvent()
}
const onAdded = (newEvent: TimeTablePayload[0]) => {
  events.value.push(parseBackendEventToVueCal(newEvent))
}

const onEdited = (event: ModelEdit) => {
  const foundEventIndex = events.value.findIndex((entry) => {
    return entry.id === event.id
  })
  if (foundEventIndex !== -1) {
    events.value[foundEventIndex].title = event.title
    events.value[foundEventIndex].content = event.details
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
  openDialogEvent()
}

const isConfirmDialogOpen = ref(false)
const confirmDialogData = ref()
const onDeleteEvent = (event: TimetableEvent) => {
  isConfirmDialogOpen.value = true
  confirmDialogData.value = event
}

const onConfirmRemove = async (event: TimetableEvent) => {
  const success = await useApiCall(`/gaming/timetable/${event.id}`, {
    method: 'delete',
  })
  if (success) {
    events.value = events.value.filter((entry) => {
      return entry.id !== event.id
    })
  }
}
</script>
