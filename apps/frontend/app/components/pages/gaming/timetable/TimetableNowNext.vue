<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="timetable"
        :title="$t('pages.timetable.nowNext')"
        :show-more-link="showMoreLink"
      />
    </VCol>
    <VCol cols="12">
      <LayoutWidgetList
        v-if="shownEvents.length"
        :items="shownEvents"
        item-key="key"
      >
        <template #default="{ item: event }">
          <TimetableAgendaEntry :event="event" :show-day="!isToday(event)" />
        </template>
      </LayoutWidgetList>
      <LoadFailed v-else-if="isLoadFailed" :on-retry="refresh" />
      <LayoutWidget v-else :enable-header="false">
        <template #widget-content>
          <p class="text-medium-emphasis" data-testid="timetable-nothing-next">
            {{ $t('pages.timetable.nothingNext') }}
          </p>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { isSameDay } from 'date-fns'
import LoadFailed from '~/components/common/LoadFailed.vue'
import LayoutWidgetList from '~/components/layout/Widget/LayoutWidgetList.vue'
import TimetableAgendaEntry from '~/components/pages/gaming/timetable/TimetableAgendaEntry.vue'
import toTimetableEvent from '~/components/pages/gaming/timetable/toTimetableEvent'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useTimeZone from '~/composables/useTimeZone'
import pollInterval from '~/utils/pollInterval'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'

interface Props {
  showMoreLink?: string
  // how many of the running and next events are shown
  maxEntries?: number
}

const props = withDefaults(defineProps<Props>(), {
  showMoreLink: '',
  maxEntries: 3,
})

const $timetable = useTimetable()
const { data, refresh } = await useAsyncData('timetable-now-next', async () => {
  return await $timetable.apiList()
})
// the starts of the tournaments follow their own topic
useLiveUpdates(
  [LiveUpdateTopic.TIMETABLE, LiveUpdateTopic.TOURNAMENTS],
  refresh,
)
// a failed reload keeps the events shown
const entries = useLastLoaded(data, [])
const isLoadFailed = useLoadFailed(data)
// The status follows the clock, so an event moves on from next to now without a reload
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})

// What is running right now first, then what comes next, without the past. A tournament is now while its check-in is
// open, so the players see it in time to check in.
const shownEvents = computed(() => {
  const events = entries.value
    .map((entry) =>
      toTimetableEvent(entry, { editable: false, deletable: false }, now.value),
    )
    .sort((eventA, eventB) => eventA.start.getTime() - eventB.start.getTime())
  const running = events.filter((event) => event.status === 'running')
  const upcoming = events.filter((event) => event.status === 'upcoming')
  return [...running, ...upcoming].slice(0, props.maxEntries)
})

const { inTimeZone } = useTimeZone()
const isToday = (event: TimetableEvent) => {
  return isSameDay(event.start, now.value, { in: inTimeZone.value })
}
</script>
