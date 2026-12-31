<template>
  <VMenu
    v-model="isOpen"
    :close-on-content-click="false"
    activator="parent"
    location="end"
  >
    <template #activator>
      <!-- the calendar draws its entries as plain divs, so the entry takes the focus and opens on Enter or Space -->
      <div
        :class="{ 'is-highlighted': typedEvent.highlighted }"
        :data-highlight-id="
          typedEvent.kind === 'entry' ? typedEvent.id : undefined
        "
        class="timetable-event"
        tabindex="0"
        role="button"
        aria-haspopup="dialog"
        :aria-expanded="isOpen"
        data-testid="timetable-event"
        @keydown.enter.prevent="open"
        @keydown.space.prevent="open"
      >
        <p class="timetable-event__line">
          <!-- the bell shows on the entry, not only in its popup -->
          <VIcon
            v-if="typedEvent.reminded"
            :icon="mdiBell"
            size="x-small"
            class="mr-1"
            data-testid="timetable-event-reminded"
            :aria-label="$t('pages.timetable.remind.isSet')"
            role="img"
          />
          <VIcon
            v-if="typedEvent.kind === 'tournament'"
            :icon="mdiTrophy"
            size="x-small"
            class="mr-1"
            data-testid="timetable-event-trophy"
            :aria-label="$t('pages.timetable.tournament')"
            role="img"
          />
          <b>{{ typedEvent.title }}</b>
        </p>
        <p class="timetable-event__line mb-1">
          <span data-testid="timetable-event-time">{{ timeText }}</span>
          <!-- the status in words as well, the color alone does not reach everyone -->
          <span v-if="statusText" data-testid="timetable-event-status">
            · {{ statusText }}
          </span>
        </p>
        <p class="timetable-event__content">{{ description }}</p>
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
        <!-- a tournament is edited on its own page, so only an entry has the buttons -->
        <template v-if="typedEvent.kind === 'entry'">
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
      </template>
      <template #widget-content>
        <div class="timetable-event__details">{{ description }}</div>
        <!-- the tournament's page holds its brackets and the check-in -->
        <NuxtLink
          v-if="typedEvent.kind === 'tournament'"
          :to="`/gaming/tournaments/${typedEvent.tournamentId}`"
          class="d-inline-block mt-2"
        >
          {{ $t('pages.timetable.openTournament') }}
        </NuxtLink>
      </template>
      <template #widget-content-action>
        <!-- nothing to undo here, the popup only shows the entry -->
        <VBtn color="secondary" @click="close">
          {{ $t('form.close') }}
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
import type {
  TimetableEntryEvent,
  TimetableEvent,
} from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
// @ts-expect-error what the fuck
import type { CalendarEvent } from 'vuetify/lib/components/VCalendar/types'
import { mdiBell, mdiTrophy } from '@mdi/js'
import useTimeZone from '~/composables/useTimeZone'
import { toWallClock } from '~/utils/wallClock'

interface Props {
  event: CalendarEvent
}

const props = defineProps<Props>()

const $emit = defineEmits<{
  edit: [event: TimetableEntryEvent]
  delete: [event: TimetableEntryEvent]
  remind: [event: TimetableEvent]
}>()

const typedEvent = computed(() => {
  return props.event as TimetableEvent
})

// upcoming is the usual case, only the others are named
const $i18n = useI18n()
const statusText = computed(() => {
  // the check-in is what the players have to act on, so it takes the place of the status
  if (typedEvent.value.kind === 'tournament' && typedEvent.value.checkInOpen) {
    return $i18n.t('pages.timetable.checkInOpen')
  }
  const { status } = typedEvent.value
  if (status === 'running' || status === 'past') {
    return $i18n.t(`pages.timetable.legend.${status}`)
  }
  return ''
})

// in the party's zone, like the calendar around it and the agenda on a phone
const { timeZone } = useTimeZone()
const startTime = computed(() =>
  toWallClock(typedEvent.value.start, timeZone.value).slice(11),
)
const endTime = computed(() =>
  toWallClock(typedEvent.value.end, timeZone.value).slice(11),
)
// a tournament has a start and no end, the half hour it is drawn with is no end of it
const timeText = computed(() =>
  typedEvent.value.kind === 'tournament'
    ? startTime.value
    : `${startTime.value} - ${endTime.value}`,
)
const description = computed(() =>
  typedEvent.value.kind === 'tournament'
    ? (typedEvent.value.gameName ?? '')
    : typedEvent.value.content,
)

const isOpen = ref(false)

const open = () => {
  isOpen.value = true
}
const close = () => {
  isOpen.value = false
}
// the event without what the calendar added to it
const toEntryEvent = (
  timeTableEvent: TimetableEntryEvent,
): TimetableEntryEvent => ({
  kind: 'entry',
  key: timeTableEvent.key,
  id: timeTableEvent.id,
  start: timeTableEvent.start,
  end: timeTableEvent.end,
  title: timeTableEvent.title,
  content: timeTableEvent.content,
  timed: timeTableEvent.timed,
})
const onEdit = (timeTableEvent: TimetableEntryEvent) => {
  $emit('edit', toEntryEvent(timeTableEvent))
  close()
}
const onDelete = (timeTableEvent: TimetableEntryEvent) => {
  $emit('delete', toEntryEvent(timeTableEvent))
  close()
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
