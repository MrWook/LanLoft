<template>
  <div class="tournament-standings" data-testid="tournament-standings">
    <h2 v-if="!compact" class="tournament-standings__title">
      {{ $t('pages.tournaments.tabs.standings') }}
    </h2>
    <p
      v-if="!hasPlaces && !compact"
      class="text-body-2 text-medium-emphasis"
      data-testid="tournament-standings-hint"
    >
      {{ $t('pages.tournaments.standings.hint') }}
    </p>
    <TournamentLeagueTable
      v-else-if="hasPlaces && mode === TournamentMode.ROUND_ROBIN"
      :rows="details.standings"
      :teams="details.teams"
      :own-team-id="details.ownTeamId"
      :compact="compact"
    />
    <TournamentSwissTable
      v-else-if="hasPlaces && mode === TournamentMode.SWISS"
      :rows="details.standings"
      :teams="details.teams"
      :own-team-id="details.ownTeamId"
      :compact="compact"
    />
    <TournamentLeaderboard
      v-else-if="hasPlaces && isFfa"
      :rows="details.standings"
      :teams="details.teams"
      :rounds="details.tournament.settings.rounds ?? 0"
      :own-team-id="details.ownTeamId"
      :compact="compact"
    />
    <!-- teams with the same place stay next to each other with that place, e.g. 5, 5, 7 -->
    <TournamentTable
      v-else-if="hasPlaces"
      :rows="details.standings"
      :teams="details.teams"
      :own-team-id="details.ownTeamId"
      :columns="[]"
      :compact="compact"
    />
  </div>
</template>

<script lang="ts" setup>
import TournamentLeaderboard from '~/components/pages/gaming/tournaments/TournamentLeaderboard.vue'
import TournamentLeagueTable from '~/components/pages/gaming/tournaments/TournamentLeagueTable.vue'
import TournamentSwissTable from '~/components/pages/gaming/tournaments/TournamentSwissTable.vue'
import TournamentTable from '~/components/pages/gaming/tournaments/TournamentTable.vue'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  details: TournamentDetails
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), { compact: false })

const mode = computed(() => props.details.tournament.mode)
const isFfa = computed(
  () =>
    mode.value === TournamentMode.FFA_RANK_POINTS ||
    mode.value === TournamentMode.FFA_SCORE,
)

// Until the first places are known (a finished match in a league, the end of an elimination tournament) the standings
// have nothing to tell, and the overlay of a stream shows nothing instead of the hint
const hasPlaces = computed(() =>
  props.details.standings.some(({ place }) => place !== null),
)
</script>

<style lang="scss" scoped>
.tournament-standings {
  min-width: 0;
}

.tournament-standings__title {
  margin: 0 0 16px;
  font-size: 1.25rem;
  font-weight: 600;
}
</style>
