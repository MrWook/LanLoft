<template>
  <button
    type="button"
    class="match-card"
    :class="{ 'match-card--bye': match.isBye }"
    data-testid="tournament-match"
    @click="$emit('select', match)"
  >
    <span class="match-card__teams">
      <span
        v-for="row in rows"
        :key="row.slot"
        class="match-card__team"
        :class="{
          'match-card__team--winner': row.isWinner,
          'match-card__team--own': row.isOwn,
          'match-card__team--empty': row.isFree,
          'match-card__team--unknown': row.isUnknown,
        }"
        data-testid="tournament-match-team"
      >
        <span class="match-card__name" :title="row.name ?? undefined">
          <template v-if="row.name !== null">{{ row.name }}</template>
          <template v-else-if="row.isUnknown">
            {{ $t('pages.tournaments.match.unknownTeam') }}
          </template>
          <template v-else-if="match.isBye">
            {{ $t('pages.tournaments.match.bye') }}
          </template>
          <template v-else>—</template>
        </span>
        <span v-if="row.isWinner" class="d-sr-only">
          {{ $t('pages.tournaments.match.winner') }}
        </span>
        <span
          v-if="row.isOwn"
          class="d-sr-only"
          data-testid="tournament-match-own"
        >
          {{ $t('pages.tournaments.teams.ownTeam') }}
        </span>
        <span
          v-if="row.result !== null"
          class="match-card__result arena-numerals"
          data-testid="tournament-match-score"
        >
          {{ row.result }}
        </span>
      </span>
    </span>
    <span
      v-if="statusColor !== undefined || match.server"
      class="match-card__footer"
    >
      <VChip
        v-if="statusColor !== undefined"
        :color="statusColor"
        size="x-small"
        variant="outlined"
        data-testid="tournament-match-status"
      >
        {{ $t(`pages.tournaments.matchStatuses.${match.status}`) }}
      </VChip>
      <span
        v-if="match.server"
        class="match-card__server"
        data-testid="tournament-match-server"
      >
        {{ match.server.address }}
      </span>
    </span>
  </button>
</template>

<script lang="ts" setup>
import { matchStatusColors } from '~/components/pages/gaming/tournaments/tournamentLabels'
import type {
  TournamentDetailsMatch,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  match: TournamentDetailsMatch
  teams: TournamentDetailsTeam[]
  // how many teams of a finished match move on to the next match
  advanceCount: number
  ownTeamId: number | null
  // how many teams a match of the bracket has: the card shows a row for each, also for the ones still to come
  matchSize?: number
}

const props = withDefaults(defineProps<Props>(), { matchSize: 2 })
defineEmits<{
  select: [match: TournamentDetailsMatch]
}>()

// Only the statuses that ask for something have a color, and are told by a chip
const statusColor = computed(() => matchStatusColors[props.match.status])

const rowCount = computed(() =>
  Math.max(props.matchSize, ...props.match.teams.map(({ slot }) => slot + 1)),
)

// Every team of the best ranks moves on, the final has no next match and only its winner counts
const movingOnRank = computed(() =>
  props.match.nextMatchId === null ? 1 : props.advanceCount,
)

// A finished match whose teams all share the first place is a draw, which nobody won. Some of the teams of a heat
// sharing it is not: they all moved on.
const isDraw = computed(
  () =>
    props.match.status === TournamentMatchStatus.DONE &&
    props.match.teams.length > 1 &&
    props.match.teams.every((team) => team.rank === 1),
)

// A team sits in the row of its slot, the other rows wait for their team. A team the list doesn't know has no name to
// show, which is not the same as a free slot.
const slotRows = computed(() =>
  Array.from({ length: rowCount.value }, (_, slot) => {
    const entry = props.match.teams.find((team) => team.slot === slot)
    if (!entry) {
      return {
        slot,
        name: null,
        isFree: true,
        isUnknown: false,
        result: null,
        isWinner: false,
        isOwn: false,
      }
    }
    const name = props.teams.find((team) => team.id === entry.teamId)?.name
    return {
      slot,
      name: name ?? null,
      isFree: false,
      isUnknown: name === undefined,
      // the score, or the place of a team in a match of more than two. A bye has no result to tell.
      result: props.match.isBye
        ? null
        : (entry.score ?? (entry.rank === null ? null : `${entry.rank}.`)),
      isWinner:
        props.match.status === TournamentMatchStatus.DONE &&
        !isDraw.value &&
        entry.rank !== null &&
        entry.rank <= movingOnRank.value,
      isOwn: entry.teamId === props.ownTeamId,
      rank: entry.rank,
    }
  }),
)

// Once a match of more than two teams is done, such as a heat, its teams are listed by their places, the ones sharing
// a place by slot. Until then the slots show where the matches that feed it put them, and a bye has no result to order
// by. A match of two keeps its slots, as a bracket does, and marks its winner.
const rows = computed(() => {
  const isRanked =
    props.match.status === TournamentMatchStatus.DONE &&
    !props.match.isBye &&
    props.match.teams.length > 2 &&
    props.match.teams.some(({ rank }) => rank !== null)
  if (!isRanked) {
    return slotRows.value
  }
  const rankOf = (row: { rank?: number | null }) =>
    row.rank ?? Number.POSITIVE_INFINITY
  return [...slotRows.value].sort(
    (first, second) =>
      rankOf(first) - rankOf(second) || first.slot - second.slot,
  )
})
</script>

<style lang="scss" scoped>
.match-card {
  display: flex;
  flex-direction: column;
  flex: none;
  width: 220px;
  padding: 0;
  overflow: hidden;
  font: inherit;
  text-align: left;
  color: rgb(var(--v-theme-on-surface));
  cursor: pointer;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgb(var(--v-theme-seam));
  border-radius: 4px;

  &:hover {
    border-color: rgb(var(--v-theme-primary));
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
  }
}

// A bye has nothing to play, it only passes its team on
.match-card--bye {
  background: transparent;
  border-style: dashed;

  .match-card__team {
    min-height: 24px;
  }
}

.match-card__teams {
  display: flex;
  flex-direction: column;
}

.match-card__team {
  display: flex;
  align-items: center;
  column-gap: 8px;
  min-height: 32px;
  padding: 0 10px;
  font-size: 0.9375rem;

  & + & {
    border-top: 1px solid rgb(var(--v-theme-seam));
  }
}

.match-card__team--empty {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.match-card__team--unknown {
  font-style: italic;
}

.match-card__team--winner {
  font-weight: 700;

  .match-card__result {
    color: rgb(var(--v-theme-success));
  }
}

// The attendee's own team, tinted in the amber of what concerns them now. The bar at its edge tells it apart without
// relying on the tint alone, a screen reader hears it from the hidden text.
.match-card__team--own {
  background: rgba(var(--v-theme-primary), 0.16);
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-primary));
}

.match-card__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.match-card__result {
  flex: none;
  min-width: 1.5em;
  // a scoreboard digit, readable on the projector
  font-size: 1.5rem;
  line-height: 1;
  text-align: right;
}

.match-card__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 4px 10px;
  border-top: 1px solid rgb(var(--v-theme-seam));
}

.match-card__server {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  overflow-wrap: anywhere;
}
</style>
