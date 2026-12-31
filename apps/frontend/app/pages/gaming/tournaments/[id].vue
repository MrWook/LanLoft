<template>
  <LoadFailed v-if="isLoadFailed" :on-retry="retryLoad" />
  <TournamentView v-else-if="details" :details="details" :refresh="refresh" />
</template>

<script lang="ts" setup>
import LoadFailed from '~/components/common/LoadFailed.vue'
import TournamentView from '~/components/pages/gaming/tournaments/TournamentView.vue'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useUser from '~/composables/useUser'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const route = useRoute()
const $tournaments = useTournaments()

// something like "7x" or "-3" can't be the id of a tournament, there is nothing to ask the backend for. Fatal, so it
// shows the error page on client side navigation as well.
const idParam = String(route.params.id)
if (!/^\d+$/.test(idParam) || Number(idParam) < 1) {
  throw createError({ status: 404, fatal: true })
}
const id = Number(idParam)

// Only a tournament the backend does not know is "not found". Any other failure, e.g. while the backend restarts, is
// a load that failed, which a retry helps. The callback sets a flag, which TypeScript would keep narrowed in a let.
const refusal = { isNotFound: false }
const { data, refresh } = await useAsyncData(`tournament-${id}`, async () => {
  refusal.isNotFound = false
  return await $tournaments.apiDetails(id, () => {
    refusal.isNotFound = true
  })
})
if (!data.value && refusal.isNotFound) {
  throw createError({ status: 404, fatal: true })
}
const isLoadFailed = useLoadFailed(data)
// a retry that finds the tournament gone, e.g. deleted while the backend was away, shows the error page like a first load
const retryLoad = async () => {
  await refresh()
  if (!data.value && refusal.isNotFound) {
    showError(createError({ status: 404, fatal: true }))
  }
}
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, refresh)
// the seat of a captain comes with the details
useLiveUpdates(LiveUpdateTopic.SEATING, refresh)
// the own team comes with the details, it changes with the login
const { user } = useUser()
watch(
  () => user.value.userId,
  () => {
    void refresh()
  },
)

// a failed reload keeps the tournament shown
const details = useLastLoaded<TournamentDetails | null>(data, null)
</script>
