<template>
  <VAlert
    v-if="nextMatch"
    :color="matchStatusColors[nextMatch.status]"
    variant="tonal"
    data-testid="tournament-next-match"
  >
    <div class="next-match">
      <div class="next-match__text">
        <div class="text-overline">
          {{ $t('pages.tournaments.nextMatch.header') }}
        </div>
        <div class="text-subtitle-1 font-weight-bold">
          {{ $t(label.key, label.params ?? {}) }}
          <VChip
            :color="matchStatusColors[nextMatch.status]"
            size="x-small"
            variant="tonal"
            class="ml-1"
          >
            {{ $t(`pages.tournaments.matchStatuses.${nextMatch.status}`) }}
          </VChip>
        </div>
        <div data-testid="tournament-next-match-opponents">
          {{
            opponents
              ? $t('pages.tournaments.nextMatch.against', { teams: opponents })
              : $t('pages.tournaments.nextMatch.noOpponent')
          }}
        </div>
        <div
          v-if="nextMatch.server"
          class="next-match__server"
          data-testid="tournament-next-match-server"
        >
          <span>{{ nextMatch.server.address }}</span>
          <CopyToClipboard
            :model-value="nextMatch.server.address"
            :label="$t('pages.tournaments.home.copyServer')"
          />
        </div>
      </div>
      <VBtn
        color="primary"
        variant="flat"
        data-testid="tournament-next-match-open"
        @click="emit('select', nextMatch)"
      >
        {{ $t('pages.tournaments.nextMatch.open') }}
      </VBtn>
    </div>
  </VAlert>
</template>

<script lang="ts" setup>
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import {
  matchLabel,
  matchStatusColors,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStatus,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  details: TournamentDetails
}

const props = defineProps<Props>()
const emit = defineEmits<{
  select: [match: TournamentDetailsMatch]
}>()

const $i18n = useI18n()

// A match the team plays now comes before one that waits for its other teams, the earlier round before the later one
const isActive = (match: TournamentDetailsMatch) =>
  match.status !== TournamentMatchStatus.PENDING
const nextMatch = computed(() => {
  const { ownTeamId, matches, tournament } = props.details
  if (ownTeamId === null || tournament.status !== TournamentStatus.RUNNING) {
    return null
  }
  const open = matches.filter(
    (match) =>
      !match.isBye &&
      match.status !== TournamentMatchStatus.DONE &&
      match.teams.some(({ teamId }) => teamId === ownTeamId),
  )
  return (
    open.sort(
      (first, second) =>
        Number(isActive(second)) - Number(isActive(first)) ||
        first.round - second.round ||
        first.position - second.position,
    )[0] ?? null
  )
})

const label = computed(() =>
  nextMatch.value
    ? matchLabel(nextMatch.value, props.details.matches)
    : { key: '' },
)

const opponents = computed(() =>
  (nextMatch.value?.teams ?? [])
    .filter(({ teamId }) => teamId !== props.details.ownTeamId)
    .sort((first, second) => first.slot - second.slot)
    .map(
      ({ teamId }) =>
        props.details.teams.find((team) => team.id === teamId)?.name ??
        $i18n.t('pages.tournaments.match.unknownTeam'),
    )
    .join(', '),
)
</script>

<style lang="scss" scoped>
.next-match {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  &__server {
    display: flex;
    align-items: center;
    gap: 4px;
  }
}
</style>
