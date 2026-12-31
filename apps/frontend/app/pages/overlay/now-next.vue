<template>
  <div class="overlay-now-next" data-testid="overlay-now-next">
    <ScreenNowNext :running="running" :next="next" :now="now" />
  </div>
</template>

<script lang="ts" setup>
import ScreenNowNext from '~/components/pages/screen/ScreenNowNext.vue'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useTimetableLiveUpdates from '~/composables/pages/gaming/useTimetableLiveUpdates'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useServerClock from '~/composables/utils/useServerClock'
import { getTimetableNowNext } from '~/utils/timetableNowNext'

definePageMeta({ layout: 'overlay' })

// The timetable carries no server time, so the overlay reads it from the public announcement list, the one the big
// screen and the announcements overlay take it from as well.
const [timetable, clockList] = await Promise.all([
  useAsyncData('overlay-timetable', () => useTimetable().apiList()),
  useAsyncData('overlay-now-next-clock', () =>
    useAnnouncements().apiList({ publicOnly: true }),
  ),
])
const entries = useLastLoaded(timetable.data, [])
// follows the starts of the tournaments and the setting that lists them as well, and takes the server's time anew
// with each load
useTimetableLiveUpdates(async () => {
  await Promise.all([timetable.refresh(), clockList.refresh()])
})

// A clock, not a refetch: what is running changes without any data changing. The stream PC's own clock may be off,
// so it counts with the server's time, as the big screen does; until that arrived, and after a failed load, with the
// device's clock or the offset taken last.
const { now, sync } = useServerClock()
watch(
  () => clockList.data.value,
  (list) => {
    if (list) {
      sync(list.serverTime)
    }
  },
  { immediate: true },
)

// the entries and the starts of the tournaments, several of which may run side by side
const nowNext = computed(() => getTimetableNowNext(entries.value, now.value))
const running = computed(() => nowNext.value.running)
const next = computed(() => nowNext.value.next)
</script>
