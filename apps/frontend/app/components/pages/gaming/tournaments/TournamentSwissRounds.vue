<template>
  <TournamentMatchList
    :matches="matches"
    :teams="teams"
    :own-team-id="ownTeamId"
    round-key="pages.tournaments.stages.swissRound"
    :match-size="2"
    @select="$emit('select', $event)"
  />
</template>

<script lang="ts" setup>
import TournamentMatchList from '~/components/pages/gaming/tournaments/TournamentMatchList.vue'
import type {
  TournamentDetailsMatch,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

// The pairings of the Swiss rounds, one round under the other. A bye is a card of its own, which says so in the empty
// slot, so every team of a round shows up in it.
interface Props {
  // the matches of the Swiss rounds, without the top cut
  matches: TournamentDetailsMatch[]
  teams: TournamentDetailsTeam[]
  ownTeamId: number | null
}

defineProps<Props>()
defineEmits<{
  select: [match: TournamentDetailsMatch]
}>()
</script>
