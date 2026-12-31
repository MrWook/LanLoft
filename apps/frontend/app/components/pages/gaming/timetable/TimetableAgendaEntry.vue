<template>
  <div
    :class="[
      `agenda-entry--${status}`,
      { 'is-highlighted': event.highlighted },
    ]"
    :data-highlight-id="event.kind === 'entry' ? event.id : undefined"
    class="agenda-entry"
    data-testid="timetable-agenda-entry"
  >
    <!-- the time above the title instead of next to it, which leaves the title room on phones -->
    <div class="agenda-entry__body">
      <div class="agenda-entry__time" data-testid="timetable-agenda-time">
        <span v-if="showDay" class="agenda-entry__day">
          {{ $d(event.start, 'weekDayShort') }}
        </span>
        <!-- the template drops the space between the spans, which screen readers and copying need -->
        {{ ' ' }}
        <!-- the start lit like a scoreboard, the end beside it in the plain type -->
        <span class="agenda-entry__start arena-numerals">
          {{ format(event.start, 'HH:mm', { in: inTimeZone }) }}
        </span>
        <!-- a tournament has a start and no end -->
        <span v-if="event.kind === 'entry'" class="agenda-entry__end">
          – {{ format(event.end, 'HH:mm', { in: inTimeZone }) }}
        </span>
      </div>
      <div class="agenda-entry__headline">
        <template v-if="event.kind === 'tournament'">
          <VIcon
            :icon="mdiTrophy"
            size="small"
            data-testid="timetable-agenda-trophy"
            :aria-label="$t('pages.timetable.tournament')"
            role="img"
          />
          <!-- the tournament's page holds its brackets and the check-in -->
          <NuxtLink
            :to="`/gaming/tournaments/${event.tournamentId}`"
            class="agenda-entry__title agenda-entry__link"
          >
            {{ event.title }}
          </NuxtLink>
          <!-- the check-in is what the players have to act on, so it takes the place of the status -->
          <VChip
            v-if="isCheckInOpen"
            :color="timetableEventColors.running"
            data-testid="timetable-agenda-check-in"
            label
            size="small"
            variant="flat"
          >
            {{ $t('pages.timetable.checkInOpen') }}
          </VChip>
        </template>
        <span v-else class="agenda-entry__title">{{ event.title }}</span>
        <!-- upcoming is the usual case, only the others are named -->
        <VChip
          v-if="status !== 'upcoming' && !isCheckInOpen"
          :color="timetableEventColors[status]"
          data-testid="timetable-agenda-status"
          label
          size="small"
          variant="flat"
        >
          {{ $t(`pages.timetable.legend.${status}`) }}
        </VChip>
      </div>
      <p
        v-if="event.kind === 'entry' && event.content"
        class="agenda-entry__content text-body-2 text-medium-emphasis"
      >
        {{ event.content }}
      </p>
      <p
        v-if="event.kind === 'tournament' && event.gameName"
        class="agenda-entry__content text-body-2 text-medium-emphasis"
      >
        {{ event.gameName }}
      </p>
    </div>
    <div
      v-if="event.remindable || event.editable || event.deletable"
      class="agenda-entry__actions"
    >
      <!-- a tournament is edited on its own page, so only an entry has the buttons -->
      <TimetableRemindButton
        v-if="event.remindable"
        :reminded="Boolean(event.reminded)"
        @toggle="$emit('remind', event)"
      />
      <template v-if="event.kind === 'entry'">
        <ButtonEdit
          v-if="event.editable"
          :label="event.title"
          @click="$emit('edit', event)"
        />
        <ButtonDelete
          v-if="event.deletable"
          :label="event.title"
          @click="$emit('delete', event)"
        />
      </template>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import { mdiTrophy } from '@mdi/js'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import type {
  TimetableEntryEvent,
  TimetableEvent,
} from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import TimetableRemindButton from '~/components/pages/gaming/timetable/TimetableRemindButton.vue'
import timetableEventColors from '~/components/pages/gaming/timetable/timetableEventColors'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  event: TimetableEvent
  // the weekday in front of the time, for a list that is not grouped by day
  showDay?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showDay: false,
})

defineEmits<{
  edit: [event: TimetableEntryEvent]
  delete: [event: TimetableEntryEvent]
  remind: [event: TimetableEvent]
}>()

const status = computed(() => props.event.status ?? 'upcoming')
const isCheckInOpen = computed(
  () => props.event.kind === 'tournament' && props.event.checkInOpen,
)
const { inTimeZone } = useTimeZone()
</script>

<style lang="scss" scoped>
.agenda-entry {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.agenda-entry__time {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 4px;
  color: rgb(var(--v-theme-dim));
  font-variant-numeric: tabular-nums;
}

// big enough to read from across the hall: amber while it runs, white when it comes next, dark once it is over
.agenda-entry__start {
  font-size: 2rem;
  line-height: 1.1;
  color: rgb(var(--v-theme-on-surface));
}

.agenda-entry--running .agenda-entry__start {
  color: rgb(var(--v-theme-primary));
}

.agenda-entry--past .agenda-entry__start {
  color: rgb(var(--v-theme-dim));
}

.agenda-entry__day {
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.agenda-entry__body {
  flex: 1 1 auto;
  min-width: 0;
}

.agenda-entry__headline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.agenda-entry__title {
  font-size: 1.125rem;
  font-weight: 600;
}

.agenda-entry__link {
  color: inherit;
}

.agenda-entry__content {
  margin: 4px 0 0;
  // keeps the line breaks of the details
  white-space: pre-line;
}

.agenda-entry__actions {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
}
</style>
