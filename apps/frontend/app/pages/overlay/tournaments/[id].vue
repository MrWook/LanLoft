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

// What a load found: the tournament, or that it is gone (deleted, set back to draft, which viewers can't read, or an id
// that can't belong to one). null is a failed request.
type Lookup =
  { status: 'found'; details: TournamentDetails } | { status: 'gone' }

const gone: Lookup = { status: 'gone' }

const load = async (): Promise<Lookup | null> => {
  if (id < 1) {
    return gone
  }
  // The callback also keeps the toast of a missing tournament from showing on the stream.
  const lookup = { isNotFound: false }
  const details = await $tournaments.apiDetails(id, () => {
    lookup.isNotFound = true
  })
  if (details) {
    return { status: 'found', details }
  }
  return lookup.isNotFound ? gone : null
}
const { data, refresh } = await useAsyncData(`overlay-tournament-${id}`, load)
useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, refresh)

// A failed reload keeps the last view, a tournament that is gone empties the scene.
const lastLookup = useLastLoaded<Lookup>(data, gone)
const details = computed(() =>
  lastLookup.value.status === 'found' ? lastLookup.value.details : null,
)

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
