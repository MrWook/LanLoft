<template>
  <div
    v-if="matches.length > 0"
    class="overlay-bracket"
    data-testid="overlay-bracket"
  >
    <TournamentBracket
      :matches="matches"
      :teams="details.teams"
      :advance-count="advanceCount"
      :own-team-id="null"
      :match-size="matchSize"
      :has-grand-final="hasGrandFinal"
      compact
    />
  </div>
</template>

<script lang="ts" setup>
import TournamentBracket from '~/components/pages/gaming/tournaments/TournamentBracket.vue'
import { hasGrandFinal as hasGrandFinalIn } from '~/components/pages/gaming/tournaments/tournamentLabels'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()

// More teams than this make a bracket too wide for the scene, then only its last rounds are shown
const maxTeams = 16
const shownRounds = 3

// the main bracket: the one of an elimination tournament or the playoffs of a group stage
const bracketMatches = computed(() => {
  const ofStage = (stage: TournamentMatchStage) =>
    props.details.matches.filter((match) => match.stage === stage)
  const bracket = ofStage(TournamentMatchStage.BRACKET)
  return bracket.length > 0 ? bracket : ofStage(TournamentMatchStage.PLAYOFFS)
})

const settings = computed(() => props.details.tournament.settings)
const isBracketStage = computed(
  () => bracketMatches.value.at(0)?.stage === TournamentMatchStage.BRACKET,
)
const matchSize = computed(() =>
  isBracketStage.value ? (settings.value.matchSize ?? 2) : 2,
)
const advanceCount = computed(() =>
  isBracketStage.value ? settings.value.advancePerMatch : 1,
)
const hasGrandFinal = computed(
  () => isBracketStage.value && hasGrandFinalIn(props.details.matches),
)

const matches = computed(() => {
  const all = bracketMatches.value
  const rounds = [...new Set(all.map(({ round }) => round))].sort(
    (a, b) => a - b,
  )
  const firstRound = rounds.at(0)
  const teamCount =
    all.filter(({ round }) => round === firstRound).length * matchSize.value
  if (teamCount <= maxTeams) {
    return all
  }
  const shown = new Set(rounds.slice(-shownRounds))
  return all.filter(({ round }) => shown.has(round))
})
</script>

<style lang="scss" scoped>
.overlay-bracket {
  display: inline-block;
}
</style>
