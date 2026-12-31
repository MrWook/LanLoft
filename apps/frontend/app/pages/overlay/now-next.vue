<template>
  <div class="overlay-now-next" data-testid="overlay-now-next">
    <ScreenNowNext :running="running" :next="next" :now="now" />
  </div>
</template>

<script lang="ts" setup>
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ScreenNowNext from '~/components/pages/screen/ScreenNowNext.vue'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import pollInterval from '~/utils/pollInterval'

definePageMeta({ layout: 'overlay' })

const timetable = await useAsyncData('overlay-timetable', () =>
  useTimetable().apiList(),
)
const entries = useLastLoaded(timetable.data, [])
useLiveUpdates(LiveUpdateTopic.TIMETABLE, timetable.refresh)

// a clock, not a refetch: what is running changes without any data changing
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})

const sortedEntries = computed(() =>
  [...entries.value].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  ),
)
// several entries may run side by side, e.g. two tournaments
const running = computed(() =>
  sortedEntries.value.filter(
    (entry) =>
      new Date(entry.start) <= now.value && now.value <= new Date(entry.end),
  ),
)
const next = computed(
  () =>
    sortedEntries.value.find((entry) => new Date(entry.start) > now.value) ??
    null,
)
</script>
