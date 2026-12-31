<template>
  <TournamentTable
    :rows="rows"
    :teams="teams"
    :own-team-id="ownTeamId"
    :columns="columns"
    :advance-count="advanceCount"
    :compact="compact"
    data-testid="tournament-league-table"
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
  ownTeamId: number | null
  // the first rows that go through to the next stage, none by default
  advanceCount?: number
  compact?: boolean
}

withDefaults(defineProps<Props>(), {
  advanceCount: 0,
  compact: false,
})

const tableKey = 'pages.tournaments.table'

const formatDifference = (difference: number) =>
  difference > 0 ? `+${difference}` : String(difference)

const columns: TournamentTableColumn[] = [
  {
    key: 'played',
    label: { key: `${tableKey}.played` },
    title: { key: `${tableKey}.playedFull` },
    value: (row) => row.played,
  },
  {
    key: 'wins',
    label: { key: `${tableKey}.wins` },
    title: { key: `${tableKey}.winsFull` },
    value: (row) => row.wins,
  },
  {
    key: 'draws',
    label: { key: `${tableKey}.draws` },
    title: { key: `${tableKey}.drawsFull` },
    value: (row) => row.draws,
  },
  {
    key: 'losses',
    label: { key: `${tableKey}.losses` },
    title: { key: `${tableKey}.lossesFull` },
    value: (row) => row.losses,
  },
  {
    key: 'score',
    label: { key: `${tableKey}.score` },
    value: (row) => `${row.scoreFor}:${row.scoreAgainst}`,
  },
  {
    key: 'difference',
    label: { key: `${tableKey}.difference` },
    title: { key: `${tableKey}.differenceFull` },
    value: (row) => formatDifference(row.scoreFor - row.scoreAgainst),
  },
  {
    key: 'points',
    label: { key: `${tableKey}.points` },
    title: { key: `${tableKey}.pointsFull` },
    isTotal: true,
    value: (row) => row.points,
  },
]
</script>
