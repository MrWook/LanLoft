<template>
  <VMenu
    v-model="isOpen"
    :close-on-content-click="false"
    activator="parent"
    location="end"
  >
    <template #activator>
      <div
        :class="{ 'is-highlighted': typedEvent.highlighted }"
        :data-highlight-id="typedEvent.id"
        class="timetable-event"
      >
        <p class="timetable-event__line">
          <b>{{ typedEvent.title }}</b>
        </p>
        <p class="timetable-event__line mb-1">
          {{ format(typedEvent.start, 'HH:mm') }} -
          {{ format(typedEvent.end, 'HH:mm') }}
          <!-- the status in words as well, the color alone does not reach everyone -->
          <span v-if="statusText" data-testid="timetable-event-status">
            · {{ statusText }}
          </span>
        </p>
        <p class="timetable-event__content">{{ typedEvent.content }}</p>
      </div>
    </template>
    <LayoutWidget :title="typedEvent.title" :enable-content-actions="true">
      <template #widget-header-action>
        <!-- the popup stays open, so the bell shows the new state right away -->
        <TimetableRemindButton
          v-if="typedEvent.remindable"
          :reminded="Boolean(typedEvent.reminded)"
          @toggle="$emit('remind', typedEvent)"
        />
        <ButtonEdit
          v-if="typedEvent.editable"
          :label="typedEvent.title"
          @click="onEdit(typedEvent)"
        />
        <ButtonDelete
          v-if="typedEvent.deletable"
          :label="typedEvent.title"
          @click="onDelete(typedEvent)"
        />
      </template>
      <template #widget-content>
        <div class="timetable-event__details">{{ typedEvent.content }}</div>
      </template>
      <template #widget-content-action>
        <VBtn color="secondary" @click="cancel">
          {{ $t('form.cancel') }}
        </VBtn>
      </template>
    </LayoutWidget>
  </VMenu>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import TimetableRemindButton from '~/components/pages/gaming/timetable/TimetableRemindButton.vue'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
// @ts-expect-error what the fuck
import type { CalendarEvent } from 'vuetify/lib/components/VCalendar/types'
import { format } from 'date-fns'

interface Props {
  event: CalendarEvent
}

const props = defineProps<Props>()

const $emit = defineEmits(['edit', 'delete', 'remind'])

const typedEvent = computed(() => {
  return props.event as TimetableEvent
})

// upcoming is the usual case, only the others are named
const $i18n = useI18n()
const statusText = computed(() => {
  const { status } = typedEvent.value
  if (status === 'running' || status === 'past') {
    return $i18n.t(`pages.timetable.legend.${status}`)
  }
  return ''
})

const isOpen = ref(false)

const cancel = () => {
  isOpen.value = false
}
const onEdit = (timeTableEvent: TimetableEvent) => {
  $emit('edit', {
    id: timeTableEvent.id,
    start: timeTableEvent.start,
    end: timeTableEvent.end,
    title: timeTableEvent.title,
    content: timeTableEvent.content,
  })
  cancel()
}
const onDelete = (timeTableEvent: TimetableEvent) => {
  $emit('delete', {
    id: timeTableEvent.id,
    start: timeTableEvent.start,
    end: timeTableEvent.end,
    title: timeTableEvent.title,
    content: timeTableEvent.content,
  })
  cancel()
}
</script>
<style lang="scss" scoped>
// The calendar sizes the event by its duration and does not cut off what does not fit
.timetable-event {
  height: 100%;
  padding: 2px 4px;
  overflow: hidden;

  // without the margins of the browser, so that title and time fit into an event of an hour
  p {
    margin: 0;
  }
}

// title and time stay on one line, as the calendar sets white-space: nowrap
.timetable-event__line {
  overflow: hidden;
  text-overflow: ellipsis;
}

.timetable-event__content {
  white-space: normal;
}

// keeps the line breaks of the details
.timetable-event__details {
  white-space: pre-line;
}
</style>
