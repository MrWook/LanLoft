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
import { getTimetableNowNext } from '~/utils/timetableNowNext'

definePageMeta({ layout: 'overlay' })

const timetable = await useAsyncData('overlay-timetable', () =>
  useTimetable().apiList(),
)
const entries = useLastLoaded(timetable.data, [])
// the starts of the tournaments follow their own topic
useLiveUpdates(
  [LiveUpdateTopic.TIMETABLE, LiveUpdateTopic.TOURNAMENTS],
  timetable.refresh,
)

// a clock, not a refetch: what is running changes without any data changing
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})

// the entries and the starts of the tournaments, several of which may run side by side
const nowNext = computed(() => getTimetableNowNext(entries.value, now.value))
const running = computed(() => nowNext.value.running)
const next = computed(() => nowNext.value.next)
</script>
