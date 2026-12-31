<template>
  <div class="tournament-standings" data-testid="tournament-standings">
    <h2 class="tournament-standings__title">
      {{ $t('pages.tournaments.tabs.standings') }}
    </h2>
    <p
      v-if="!hasPlaces"
      class="text-body-2 text-medium-emphasis"
      data-testid="tournament-standings-hint"
    >
      {{ $t('pages.tournaments.standings.hint') }}
    </p>
    <TournamentLeagueTable
      v-else-if="mode === TournamentMode.ROUND_ROBIN"
      :rows="details.standings"
      :teams="details.teams"
      :own-team-id="details.ownTeamId"
    />
    <TournamentLeaderboard
      v-else-if="isFfa"
      :rows="details.standings"
      :teams="details.teams"
      :rounds="details.tournament.settings.rounds"
      :own-team-id="details.ownTeamId"
    />
    <VTable v-else class="tournament-standings__table">
      <thead>
        <tr>
          <th scope="col" class="tournament-standings__place">
            {{ $t('pages.tournaments.table.place') }}
          </th>
          <th scope="col">{{ $t('pages.tournaments.table.team') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="entry in entries"
          :key="entry.row.teamId"
          :class="{ 'tournament-standings__row--own': entry.isOwn }"
          :aria-current="entry.isOwn ? 'true' : undefined"
          data-testid="tournament-table-row"
        >
          <td class="tournament-standings__place">
            {{ entry.row.place ?? '–' }}
          </td>
          <td class="tournament-standings__team">
            {{ entry.name ?? $t('pages.tournaments.match.unknownTeam') }}
            <span v-if="entry.isOwn" class="d-sr-only">
              {{ $t('pages.tournaments.teams.ownTeam') }}
            </span>
          </td>
        </tr>
      </tbody>
    </VTable>
  </div>
</template>

<script lang="ts" setup>
import TournamentLeaderboard from '~/components/pages/gaming/tournaments/TournamentLeaderboard.vue'
import TournamentLeagueTable from '~/components/pages/gaming/tournaments/TournamentLeagueTable.vue'
import { type TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()

const mode = computed(() => props.details.tournament.mode)
const isFfa = computed(
  () =>
    mode.value === TournamentMode.FFA_RANK_POINTS ||
    mode.value === TournamentMode.FFA_SCORE,
)

// Until the first places are known (a finished match in a league, the end of an elimination tournament) the standings
// have nothing to tell
const hasPlaces = computed(() =>
  props.details.standings.some(({ place }) => place !== null),
)

// Teams with the same place stay next to each other with that place, e.g. 5, 5, 7
const entries = computed(() =>
  props.details.standings.map((row) => ({
    row,
    name: props.details.teams.find((team) => team.id === row.teamId)?.name,
    isOwn: row.teamId === props.details.ownTeamId,
  })),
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

.tournament-standings__table {
  min-width: 0;
  max-width: 100%;
}

.tournament-standings__place {
  width: 1%;
  white-space: nowrap;
}

.tournament-standings__team {
  overflow-wrap: anywhere;
}

// The own team's row, with a bar at its start that tells it without the color
.tournament-standings__row--own {
  background: rgba(var(--v-theme-primary), 0.16);

  td:first-child {
    box-shadow: inset 3px 0 0 rgb(var(--v-theme-primary));
  }
}
</style>
