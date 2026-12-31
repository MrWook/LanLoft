<template>
  <div class="overlay-now-next" data-testid="overlay-now-next">
    <ScreenNowNext :running="running" :next="next" :now="now" />
  </div>
</template>

<script lang="ts" setup>
import ScreenNowNext from '~/components/pages/screen/ScreenNowNext.vue'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useTimetableLiveUpdates from '~/composables/pages/gaming/useTimetableLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import pollInterval from '~/utils/pollInterval'
import { getTimetableNowNext } from '~/utils/timetableNowNext'

definePageMeta({ layout: 'overlay' })

const timetable = await useAsyncData('overlay-timetable', () =>
  useTimetable().apiList(),
)
const entries = useLastLoaded(timetable.data, [])
// follows the starts of the tournaments and the setting that lists them as well
useTimetableLiveUpdates(timetable.refresh)

// a clock, not a refetch: what is running changes without any data changing
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})

// the entries and the starts of the tournaments, several of which may run side by side
const nowNext = computed(() => getTimetableNowNext(entries.value, now.value))
const running = computed(() => nowNext.value.running)
const next = computed(() => nowNext.value.next)
</script>
