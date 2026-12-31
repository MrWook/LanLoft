<template>
  <TournamentTable
    :rows="rows"
    :teams="teams"
    :own-team-id="ownTeamId"
    :columns="columns"
    :compact="compact"
    data-testid="tournament-leaderboard"
  />
</template>

<script lang="ts" setup>
import TournamentTable from '~/components/pages/gaming/tournaments/TournamentTable.vue'
import type { TournamentTableColumn } from '~/components/pages/gaming/tournaments/tournamentTableColumn'
import type { TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'

interface Props {
  // best first
  rows: TournamentStandingRow[]
  teams: TournamentDetailsTeam[]
  // how many rounds the tournament has, a column each
  rounds: number
  ownTeamId: number | null
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), { compact: false })

// A column per round with its value, null for a round the team has not played yet, and the total
const columns = computed<TournamentTableColumn[]>(() => [
  ...Array.from({ length: props.rounds }, (_, index) => ({
    key: `round-${index + 1}`,
    label: { key: 'pages.tournaments.table.round', params: { n: index + 1 } },
    value: (row: TournamentStandingRow) => row.roundValues?.[index] ?? null,
  })),
  {
    key: 'total',
    label: { key: 'pages.tournaments.table.total' },
    isTotal: true,
    value: (row) => row.points,
  },
])
</script>
