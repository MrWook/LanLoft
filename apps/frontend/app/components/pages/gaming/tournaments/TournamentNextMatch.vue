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
          v-for="opponent in opponentSeats"
          :key="opponent.teamId"
          data-testid="tournament-next-match-seat"
        >
          <NuxtLink :to="seatLink(opponent.seat.id)">
            {{
              opponentTeams.length > 1
                ? $t('pages.tournaments.nextMatch.teamCaptainAt', {
                    team: opponent.name,
                    seat: opponent.seat.label,
                  })
                : $t('pages.tournaments.nextMatch.captainAt', {
                    seat: opponent.seat.label,
                  })
            }}
          </NuxtLink>
        </div>
        <div
          class="font-weight-medium"
          data-testid="tournament-next-match-todo"
        >
          {{ $t(todo.key, todo.params) }}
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
        {{ $t(todo.button) }}
      </VBtn>
    </div>
  </VAlert>
  <VAlert
    v-else-if="ownEnd"
    :color="ownEnd.place === null ? undefined : 'success'"
    variant="tonal"
    data-testid="tournament-own-end"
  >
    {{
      ownEnd.place === null
        ? $t('pages.tournaments.nextMatch.noOpenMatch')
        : $t('pages.tournaments.nextMatch.finished', { place: ownEnd.place })
    }}
  </VAlert>
</template>

<script lang="ts" setup>
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import {
  matchLabel,
  matchStatusColors,
  seatLink,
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
const $tournaments = useTournaments()
const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus

// A match the team plays now comes before one that waits for its other teams, the earlier round before the later one
const isActive = (match: TournamentDetailsMatch) => match.status !== PENDING
const nextMatch = computed(() => {
  const { ownTeamId, matches, tournament } = props.details
  if (ownTeamId === null || tournament.status !== TournamentStatus.RUNNING) {
    return null
  }
  const open = matches.filter(
    (match) =>
      !match.isBye &&
      match.status !== DONE &&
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

// Where the own team stands once it has no match left: the place it finished in, or, while the tournament runs on,
// that it has nothing to play for now. Only the end gives a place, since a running round robin ranks by the points so
// far and the brackets place a team only when they are done.
const ownEnd = computed(() => {
  const { ownTeamId, matches, standings, tournament } = props.details
  if (ownTeamId === null || nextMatch.value) {
    return null
  }
  const hasPlayed = matches.some(
    (match) =>
      !match.isBye && match.teams.some(({ teamId }) => teamId === ownTeamId),
  )
  if (tournament.status === TournamentStatus.RUNNING && hasPlayed) {
    return { place: null }
  }
  const place =
    standings.find(({ teamId }) => teamId === ownTeamId)?.place ?? null
  return tournament.status === TournamentStatus.DONE && place !== null
    ? { place }
    : null
})

const label = computed(() =>
  nextMatch.value
    ? matchLabel(nextMatch.value, props.details.matches)
    : { key: '' },
)

const opponentTeams = computed(() =>
  (nextMatch.value?.teams ?? [])
    .filter(({ teamId }) => teamId !== props.details.ownTeamId)
    .sort((first, second) => first.slot - second.slot)
    .map(({ teamId }) => {
      const team = props.details.teams.find(({ id }) => id === teamId)
      return {
        teamId,
        name: team?.name ?? $i18n.t('pages.tournaments.match.unknownTeam'),
        seat: team?.captainSeat ?? null,
      }
    }),
)

const opponents = computed(() =>
  opponentTeams.value.map(({ name }) => name).join(', '),
)

const opponentSeats = computed(() =>
  opponentTeams.value.flatMap(({ teamId, name, seat }) =>
    seat ? [{ teamId, name, seat }] : [],
  ),
)

const teamName = (teamId: number) =>
  props.details.teams.find((team) => team.id === teamId)?.name ??
  $i18n.t('pages.tournaments.match.unknownTeam')
const isGuestTeam = (teamId: number) =>
  props.details.teams
    .find((team) => team.id === teamId)
    ?.members.every((member) => member.isGuest) ?? false

// What the own team has to do next and the button that leads there. A report waits for the other teams, or for an
// organizer when they are all guests without a user to confirm it.
const nextMatchKey = 'pages.tournaments.nextMatch'
const todo = computed(() => {
  const match = nextMatch.value
  const open = { key: '', params: {}, button: `${nextMatchKey}.open` }
  if (!match) {
    return open
  }
  const { status } = match
  switch (status) {
    case PENDING:
      return { ...open, key: `${nextMatchKey}.pending` }
    case READY:
      return {
        ...open,
        key: `${nextMatchKey}.ready`,
        button: $tournaments.isAllowedToReport.value
          ? `${nextMatchKey}.report`
          : open.button,
      }
    case REPORTED: {
      const reporter = match.reportedByTeamId
      if (reporter !== null && reporter !== props.details.ownTeamId) {
        const canAnswer =
          $tournaments.isAllowedToConfirm.value ||
          $tournaments.isAllowedToDispute.value
        return {
          key: `${nextMatchKey}.answer`,
          params: { team: teamName(reporter) },
          button: canAnswer ? `${nextMatchKey}.answerButton` : open.button,
        }
      }
      const others = match.teams.filter(({ teamId }) => teamId !== reporter)
      if (
        others.length > 0 &&
        others.every(({ teamId }) => isGuestTeam(teamId))
      ) {
        return { ...open, key: `${nextMatchKey}.waitingForAdmin` }
      }
      return {
        ...open,
        key: `${nextMatchKey}.waitingForConfirmation`,
        params: { teams: opponents.value },
      }
    }
    case DISPUTED:
      return { ...open, key: `${nextMatchKey}.disputed` }
    case DONE:
      return open
    default: {
      const unknown: never = status
      throw new Error(`Unhandled status ${JSON.stringify(unknown)}`)
    }
  }
})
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
