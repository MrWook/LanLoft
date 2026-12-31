<template>
  <TournamentTable
    :rows="rows"
    :teams="teams"
    :own-team-id="ownTeamId"
    :columns="columns"
    :advance-count="advanceCount"
    :compact="compact"
  />
</template>

<script lang="ts" setup>
import TournamentTable from '~/components/pages/gaming/tournaments/TournamentTable.vue'
import type { TournamentTableColumn } from '~/components/pages/gaming/tournaments/tournamentTableColumn'
import type { TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'

type Tiebreak = keyof NonNullable<TournamentStandingRow['tiebreaks']>

interface Props {
  // best first, in the order of the Swiss table
  rows: TournamentStandingRow[]
  teams: TournamentDetailsTeam[]
  ownTeamId: number | null
  // the first rows that make the top cut, none by default
  advanceCount?: number
  compact?: boolean
}

withDefaults(defineProps<Props>(), {
  advanceCount: 0,
  compact: false,
})

const tableKey = 'pages.tournaments.table'

// A Swiss round has no score worth summing up across opponents, so the table shows the tiebreaks in its place, in the
// order they decide a tie
const tiebreakColumn = (key: Tiebreak): TournamentTableColumn => ({
  key,
  label: { key: `${tableKey}.${key}` },
  title: { key: `${tableKey}.${key}Full` },
  value: (row) => row.tiebreaks?.[key] ?? null,
})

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
    key: 'points',
    label: { key: `${tableKey}.points` },
    title: { key: `${tableKey}.pointsFull` },
    isTotal: true,
    value: (row) => row.points,
  },
  tiebreakColumn('buchholz'),
  tiebreakColumn('medianBuchholz'),
  tiebreakColumn('sonnebornBerger'),
]
</script>
