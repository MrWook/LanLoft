<template>
  <div class="overlay-announcements" data-testid="overlay-announcements">
    <OverlayTicker :announcements="announcements" :now="now" />
  </div>
</template>

<script lang="ts" setup>
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OverlayTicker from '~/components/pages/overlay/OverlayTicker.vue'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useServerClock from '~/composables/utils/useServerClock'

definePageMeta({ layout: 'overlay' })

// An admin may be logged in on the machine of the stream, and the viewers must not read what is meant for them. The
// ticker filters the personal ones once more, so a live update can't bring one in either.
const loading = await useAsyncData('overlay-announcements', () =>
  useAnnouncements().apiList({ publicOnly: true }),
)
const list = useLastLoaded(loading.data, null)
useLiveUpdates(LiveUpdateTopic.ANNOUNCEMENTS, loading.refresh)

const announcements = computed(() => list.value?.announcements ?? [])

// A clock, so an announcement leaves the ticker when it gets old. The stream PC's own clock may be off, so it counts
// with the server's time that every list carries, as the big screen does.
const { now, sync } = useServerClock()
watch(
  list,
  (loaded) => {
    if (loaded) {
      sync(loaded.serverTime)
    }
  },
  { immediate: true },
)
</script>
