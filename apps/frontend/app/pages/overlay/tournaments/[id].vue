<template>
  <div class="overlay-tournament" data-testid="overlay-tournament">
    <template
      v-if="details && details.tournament.status !== TournamentStatus.DRAFT"
    >
      <OverlayBracket v-if="view === 'bracket'" :details="details" />
      <OverlayStandings v-else-if="view === 'standings'" :details="details" />
      <OverlayMatch v-else :details="details" />
    </template>
  </div>
</template>

<script lang="ts" setup>
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OverlayBracket from '~/components/pages/overlay/OverlayBracket.vue'
import OverlayMatch from '~/components/pages/overlay/OverlayMatch.vue'
import OverlayStandings from '~/components/pages/overlay/OverlayStandings.vue'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

definePageMeta({ layout: 'overlay' })

const route = useRoute()
const $tournaments = useTournaments()

// An overlay never shows an error page, a scene of the stream would show it to the viewers. A tournament that can't be
// read, or an id that can't belong to one, leaves the scene empty.
const idParam = String(route.params.id)
const id = /^\d+$/.test(idParam) ? Number(idParam) : 0

// the callback only keeps the toast of a missing tournament from showing on the stream
const hideNotFound = () => {
  // nothing else to do, the scene stays empty
}
const { data, refresh } = await useAsyncData(`overlay-tournament-${id}`, () =>
  id < 1 ? Promise.resolve(null) : $tournaments.apiDetails(id, hideNotFound),
)
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, refresh)

// a failed reload keeps the last view
const details = useLastLoaded<TournamentDetails | null>(data, null)

const views = ['match', 'bracket', 'standings'] as const
type View = (typeof views)[number]
const isView = (value: unknown): value is View =>
  views.some((view) => view === value)

// an unknown view falls back to the match
const view = computed((): View => {
  const { view: queried } = route.query
  const first = Array.isArray(queried) ? queried.at(0) : queried
  return isView(first) ? first : 'match'
})
</script>
