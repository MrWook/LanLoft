<template>
  <div class="tournament-match-list" data-testid="tournament-match-list">
    <section
      v-for="round in rounds"
      :key="round.round"
      class="tournament-match-list__round"
      data-testid="tournament-match-list-round"
    >
      <h3
        class="tournament-match-list__title"
        data-testid="tournament-match-list-title"
      >
        {{ $t(roundKey, { n: round.round }) }}
      </h3>
      <div class="tournament-match-list__grid">
        <TournamentMatchCard
          v-for="match in round.matches"
          :key="match.id"
          :match="match"
          :teams="teams"
          :advance-count="1"
          :own-team-id="ownTeamId"
          :match-size="matchSize ?? match.teams.length"
          @select="$emit('select', $event)"
        />
      </div>
    </section>
  </div>
</template>

<script lang="ts" setup>
import TournamentMatchCard from '~/components/pages/gaming/tournaments/TournamentMatchCard.vue'
import {
  type TournamentDetailsMatch,
  type TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

interface Props {
  matches: TournamentDetailsMatch[]
  teams: TournamentDetailsTeam[]
  ownTeamId: number | null
  // the translation key of a round's heading, it takes the number of the round as `n`
  roundKey?: string
  // how many teams a match has, null for as many as the teams in it
  matchSize?: number | null
}

const props = withDefaults(defineProps<Props>(), {
  roundKey: 'pages.tournaments.stages.round',
  matchSize: 2,
})
defineEmits<{
  select: [match: TournamentDetailsMatch]
}>()

const rounds = computed(() =>
  [...new Set(props.matches.map(({ round }) => round))]
    .sort((a, b) => a - b)
    .map((round) => ({
      round,
      matches: props.matches
        .filter((match) => match.round === round)
        .sort((a, b) => a.position - b.position),
    })),
)
</script>

<style lang="scss" scoped>
// The width of a TournamentMatchCard
$card-width: 220px;

.tournament-match-list {
  min-width: 0;
}

.tournament-match-list__round + .tournament-match-list__round {
  margin-top: 16px;
}

.tournament-match-list__title {
  margin: 0 0 8px;
  font-size: 1rem;
  font-weight: 600;
}

// As many cards per row as fit, one after the other from the left
.tournament-match-list__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, $card-width);
  gap: 12px;
  justify-content: start;
}
</style>
