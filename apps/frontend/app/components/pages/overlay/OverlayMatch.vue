<template>
  <section
    v-if="match"
    class="overlay-match"
    :class="{ 'overlay-match--own-stage': isMarked }"
    data-testid="overlay-match"
  >
    <header class="overlay-match__header">
      <span class="overlay-match__tournament">
        {{ details.tournament.name }}
      </span>
      <span class="overlay-match__label" data-testid="overlay-match-label">
        {{ $t(label.key, label.params ?? {}) }}
      </span>
    </header>
    <ul class="overlay-match__teams">
      <li
        v-for="team in teams"
        :key="team.teamId"
        class="overlay-match__team"
        :class="{ 'overlay-match__team--winner': team.isWinner }"
        data-testid="overlay-match-team"
      >
        <span class="overlay-match__name">{{ team.name }}</span>
        <span
          v-if="team.result !== null"
          class="overlay-match__result arena-numerals"
          data-testid="overlay-match-result"
        >
          {{ team.result }}
        </span>
      </li>
    </ul>
  </section>
  <p v-else class="overlay-match__waiting" data-testid="overlay-match-waiting">
    {{ $t('pages.overlay.waitingForMatch') }}
  </p>
</template>

<script lang="ts" setup>
import { matchLabel } from '~/components/pages/gaming/tournaments/tournamentLabels'
import { pickStreamMatch } from '@repo/shared/src/api/gaming/tournaments/pickStreamMatch'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()
const { t } = useI18n()

const match = computed(() => pickStreamMatch(props.details))
const isMarked = computed(
  () => match.value !== null && match.value.id === props.details.streamMatchId,
)
const label = computed(() =>
  match.value
    ? matchLabel(match.value, props.details.matches)
    : { key: 'pages.overlay.waitingForMatch' },
)

// The score of a match with scores, else the rank of a heat
const teams = computed(() => {
  const current = match.value
  if (!current) {
    return []
  }
  const isDone = current.status === TournamentMatchStatus.DONE
  const best = Math.max(...current.teams.map(({ score }) => score ?? -Infinity))
  return [...current.teams]
    .sort((a, b) => a.slot - b.slot)
    .map((team) => ({
      teamId: team.teamId,
      name:
        props.details.teams.find(({ id }) => id === team.teamId)?.name ??
        t('pages.tournaments.match.unknownTeam'),
      result: team.score ?? (team.rank === null ? null : `${team.rank}.`),
      isWinner:
        isDone &&
        (team.rank === 1 ||
          (team.rank === null && team.score !== null && team.score === best)),
    }))
})
</script>

<style lang="scss" scoped>
.overlay-match {
  display: inline-block;
  min-width: 480px;
  background: rgb(var(--v-theme-surface));
  border: var(--arena-seam);
  border-inline-start: 6px solid rgb(var(--v-theme-primary));
}

.overlay-match__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 24px;
  padding: 10px 20px;
  color: rgb(var(--v-theme-dim));
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.overlay-match__label {
  color: rgb(var(--v-theme-primary));
}

.overlay-match__teams {
  margin: 0;
  padding: 0;
  list-style: none;
}

.overlay-match__team {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 10px 20px;
  font-size: 2rem;
  font-weight: 700;
  border-top: 1px solid rgb(var(--v-theme-seam));
}

.overlay-match__team--winner .overlay-match__result {
  color: rgb(var(--v-theme-success));
}

.overlay-match__result {
  font-size: 2.25rem;
}

.overlay-match__waiting {
  display: inline-block;
  margin: 0;
  padding: 10px 20px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-dim));
  font-size: 1.5rem;
}
</style>
