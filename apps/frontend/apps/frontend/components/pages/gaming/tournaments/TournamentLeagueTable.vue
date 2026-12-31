<template>
  <VTable class="tournament-table" data-testid="tournament-league-table">
    <thead>
      <tr>
        <th scope="col" class="tournament-table__place">
          {{ $t('pages.tournaments.table.place') }}
        </th>
        <th scope="col">{{ $t('pages.tournaments.table.team') }}</th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.played') }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.wins') }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.draws') }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.losses') }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.score') }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.difference') }}
        </th>
        <th scope="col" class="tournament-table__number">
          {{ $t('pages.tournaments.table.points') }}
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
        <td class="tournament-table__place">
          {{ entry.row.place ?? '–' }}
          <template v-if="entry.isAdvancing">
            <VIcon
              :icon="mdiArrowRightBold"
              :title="$t('pages.tournaments.table.goesThrough')"
              color="success"
              size="small"
              aria-hidden="true"
              data-testid="tournament-table-advancing"
            />
            <span class="d-sr-only">
              {{ $t('pages.tournaments.table.goesThrough') }}
            </span>
          </template>
        </td>
        <td class="tournament-table__team">
          {{ entry.name ?? $t('pages.tournaments.match.unknownTeam') }}
          <span v-if="entry.isOwn" class="d-sr-only">
            {{ $t('pages.tournaments.teams.ownTeam') }}
          </span>
        </td>
        <td class="tournament-table__number">{{ entry.row.played }}</td>
        <td class="tournament-table__number">{{ entry.row.wins }}</td>
        <td class="tournament-table__number">{{ entry.row.draws }}</td>
        <td class="tournament-table__number">{{ entry.row.losses }}</td>
        <td class="tournament-table__number">
          {{ entry.row.scoreFor }}:{{ entry.row.scoreAgainst }}
        </td>
        <td class="tournament-table__number">{{ entry.difference }}</td>
        <td class="tournament-table__number tournament-table__total">
          {{ entry.row.points ?? '–' }}
        </td>
      </tr>
    </tbody>
  </VTable>
</template>

<script lang="ts" setup>
import { mdiArrowRightBold } from '@mdi/js'
import { type TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { type TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'

interface Props {
  // best first
  rows: TournamentStandingRow[]
  teams: TournamentDetailsTeam[]
  ownTeamId: number | null
  // the first rows that go through to the next stage, none by default
  advanceCount?: number
}

const props = withDefaults(defineProps<Props>(), { advanceCount: 0 })

const formatDifference = (difference: number) =>
  difference > 0 ? `+${difference}` : String(difference)

const entries = computed(() =>
  props.rows.map((row, index) => ({
    row,
    name: props.teams.find((team) => team.id === row.teamId)?.name,
    isOwn: row.teamId === props.ownTeamId,
    isAdvancing: index < props.advanceCount,
    difference: formatDifference(row.scoreFor - row.scoreAgainst),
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
