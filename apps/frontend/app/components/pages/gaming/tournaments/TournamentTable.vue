<template>
  <VTable
    class="tournament-table"
    :class="{ 'tournament-table--compact': compact }"
    :density="compact ? 'compact' : 'default'"
  >
    <thead>
      <tr>
        <th scope="col" class="tournament-table__place">
          {{ $t('pages.tournaments.table.place') }}
        </th>
        <th scope="col" class="tournament-table__team">
          {{ $t('pages.tournaments.table.team') }}
        </th>
        <th
          v-for="column in columns"
          :key="column.key"
          scope="col"
          class="tournament-table__number"
        >
          <!-- the title is for the mouse, the full word for touch and screen readers -->
          <abbr
            v-if="column.title"
            :title="$t(column.title.key, column.title.params ?? {})"
          >
            <span aria-hidden="true">
              {{ $t(column.label.key, column.label.params ?? {}) }}
            </span>
            <span class="d-sr-only">
              {{ $t(column.title.key, column.title.params ?? {}) }}
            </span>
          </abbr>
          <template v-else>
            {{ $t(column.label.key, column.label.params ?? {}) }}
          </template>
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
          <VChip
            v-if="entry.isWithdrawn"
            class="tournament-table__withdrawn"
            size="x-small"
            variant="tonal"
            data-testid="tournament-table-withdrawn"
          >
            {{ $t('pages.tournaments.table.withdrawn') }}
          </VChip>
          <span v-if="entry.isOwn" class="d-sr-only">
            {{ $t('pages.tournaments.teams.ownTeam') }}
          </span>
        </td>
        <td
          v-for="column in columns"
          :key="column.key"
          class="tournament-table__number"
          :class="{ 'tournament-table__total': column.isTotal }"
        >
          {{ column.value(entry.row) ?? '–' }}
        </td>
      </tr>
    </tbody>
  </VTable>
</template>

<script lang="ts" setup>
import { mdiArrowRightBold } from '@mdi/js'
import type { TournamentTableColumn } from '~/components/pages/gaming/tournaments/tournamentTableColumn'
import type { TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import { TournamentTeamStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  // best first
  rows: TournamentStandingRow[]
  teams: TournamentDetailsTeam[]
  ownTeamId: number | null
  // what the table shows about a team besides its place and name
  columns: TournamentTableColumn[]
  // the first rows that go through to the next stage, none by default
  advanceCount?: number
  // for the stream: smaller text
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  advanceCount: 0,
  compact: false,
})

const withdrawnTeamIds = computed(
  () =>
    new Set(
      props.teams
        .filter(({ status }) => status === TournamentTeamStatus.WITHDRAWN)
        .map(({ id }) => id),
    ),
)

// The best teams still playing go through: a team that dropped out keeps its row but takes no spot
const advancingTeamIds = computed(
  () =>
    new Set(
      props.rows
        .filter(({ teamId }) => !withdrawnTeamIds.value.has(teamId))
        .slice(0, props.advanceCount)
        .map(({ teamId }) => teamId),
    ),
)

const entries = computed(() =>
  props.rows.map((row) => ({
    row,
    name: props.teams.find(({ id }) => id === row.teamId)?.name,
    isOwn: row.teamId === props.ownTeamId,
    isAdvancing: advancingTeamIds.value.has(row.teamId),
    // A team that dropped out of a Swiss tournament keeps its row, the rounds it missed count as lost
    isWithdrawn: withdrawnTeamIds.value.has(row.teamId),
  })),
)
</script>

<style lang="scss" scoped>
.tournament-table {
  min-width: 0;
  max-width: 100%;

  // The texts for screen readers are positioned absolutely: without a positioned scroll container they belong to
  // the page and widen it by the columns scrolled out of sight
  :deep(.v-table__wrapper) {
    position: relative;
  }
}

.tournament-table--compact {
  font-size: 0.875rem;
}

// On a phone the numbers scroll sideways below the place and the team, which stay pinned at the start. A pinned cell
// covers the ones scrolling below it, so it gets the table's background, and the place a fixed width the team is
// pinned behind.
$place-width: 5rem;

.tournament-table__place,
.tournament-table__team {
  position: sticky;
  z-index: 1;
  background: rgb(var(--v-theme-surface));
}

.tournament-table__place {
  left: 0;
  width: $place-width;
  min-width: $place-width;
  white-space: nowrap;
}

// The numbers line up at their right edge, a header too
.tournament-table__number {
  text-align: end !important;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

// Wide enough for a name of two short words a line, and the seam at its end shows where the numbers scroll below
.tournament-table__team {
  left: $place-width;
  min-width: 9rem;
  overflow-wrap: break-word;
  hyphens: auto;
  border-inline-end: var(--arena-seam);
}

.tournament-table__withdrawn {
  margin-inline-start: 4px;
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

  // the tint of the row over the opaque background of a pinned cell
  .tournament-table__place,
  .tournament-table__team {
    background:
      linear-gradient(
        rgba(var(--v-theme-primary), 0.16),
        rgba(var(--v-theme-primary), 0.16)
      ),
      rgb(var(--v-theme-surface));
  }
}
</style>
