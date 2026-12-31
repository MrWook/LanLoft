<template>
  <VTable class="tournament-table" data-testid="tournament-leaderboard">
    <thead>
      <tr>
        <th scope="col" class="tournament-table__place">
          {{ $t('pages.tournaments.table.place') }}
        </th>
        <th scope="col">{{ $t('pages.tournaments.table.team') }}</th>
        <th
          v-for="round in rounds"
          :key="round"
          scope="col"
          class="tournament-table__number"
        >
          {{ $t('pages.tournaments.table.round', { n: round }) }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.total') }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="entry in entries"
        :key="entry.row.teamId"
        :class="{ 'tournament-table__row--own': entry.isOwn }"
        :aria-current="entry.isOwn ? 'true' : undefined"
        data-testid="tournament-table-row"
      >
        <td class="tournament-table__place">{{ entry.row.place ?? '–' }}</td>
        <td class="tournament-table__team">
          {{ entry.name ?? $t('pages.tournaments.match.unknownTeam') }}
          <span v-if="entry.isOwn" class="d-sr-only">
            {{ $t('pages.tournaments.teams.ownTeam') }}
          </span>
        </td>
        <td
          v-for="(value, index) in entry.values"
          :key="index"
          class="tournament-table__number"
        >
          {{ value ?? '–' }}
        </td>
        <td class="tournament-table__number tournament-table__total">
          {{ entry.row.points ?? '–' }}
        </td>
      </tr>
    </tbody>
  </VTable>
</template>

<script lang="ts" setup>
import { type TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { type TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'

interface Props {
  // best first
  rows: TournamentStandingRow[]
  teams: TournamentDetailsTeam[]
  // how many rounds the tournament has, a column each
  rounds: number
  ownTeamId: number | null
}

const props = defineProps<Props>()

// The value of every round, null for a round the team has not played yet
const entries = computed(() =>
  props.rows.map((row) => ({
    row,
    name: props.teams.find((team) => team.id === row.teamId)?.name,
    isOwn: row.teamId === props.ownTeamId,
    values: Array.from(
      { length: props.rounds },
      (_, index) => row.roundValues?.[index] ?? null,
    ),
  })),
)
</script>

<style lang="scss" scoped>
.tournament-table {
  min-width: 0;
  max-width: 100%;
}

.tournament-table__place {
  width: 1%;
  white-space: nowrap;
}

// The numbers line up at their right edge, a header too
.tournament-table__number {
  text-align: end !important;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.tournament-table__team {
  overflow-wrap: anywhere;
}

.tournament-table__total {
  font-weight: 700;
}

// The own team's row, with a bar at its start that tells it without the color
.tournament-table__row--own {
  background: rgba(var(--v-theme-primary), 0.16);

  td:first-child {
    box-shadow: inset 3px 0 0 rgb(var(--v-theme-primary));
  }
}
</style>
