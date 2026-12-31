<template>
  <header data-testid="tournament-header">
    <LayoutWidgetPageHeader name="tournaments" :title="tournament.name">
      <template #prepend>
        <ButtonBack to="/gaming/tournaments" />
      </template>
      <template #actions>
        <VBtn
          v-if="canSignUp"
          :prepend-icon="mdiAccountPlus"
          color="primary"
          variant="flat"
          :loading="isPending"
          :disabled="isPending"
          data-testid="tournament-sign-up"
          @click="$emit('signUp')"
        >
          {{ $t('pages.tournaments.teams.signUp') }}
        </VBtn>
        <VBtn
          v-if="canCheckIn"
          :prepend-icon="
            isOwnTeamCheckedIn ? mdiCloseCircleOutline : mdiCheckCircleOutline
          "
          :color="isOwnTeamCheckedIn ? undefined : 'primary'"
          :variant="isOwnTeamCheckedIn ? 'tonal' : 'flat'"
          :loading="isPending"
          :disabled="isPending"
          data-testid="tournament-check-in"
          @click="$emit('checkIn', !isOwnTeamCheckedIn)"
        >
          {{
            $t(
              isOwnTeamCheckedIn
                ? 'pages.tournaments.teams.checkOut'
                : 'pages.tournaments.teams.checkIn',
            )
          }}
        </VBtn>
        <VBtn
          v-if="canLeave"
          :prepend-icon="mdiLogout"
          variant="tonal"
          :disabled="isPending"
          data-testid="tournament-leave"
          @click="$emit('leave')"
        >
          {{ $t('pages.tournaments.teams.leave') }}
        </VBtn>
        <VMenu v-if="hasAdminActions">
          <template #activator="{ props: activator }">
            <VBtn
              v-bind="activator"
              :prepend-icon="mdiCog"
              :append-icon="mdiChevronDown"
              variant="tonal"
              data-testid="tournament-admin-menu"
            >
              {{ $t('pages.tournaments.admin.menu') }}
            </VBtn>
          </template>
          <VList density="compact">
            <VListItem
              v-if="$tournaments.isAllowedToEdit.value"
              :prepend-icon="mdiPencil"
              :title="$t('edit')"
              data-testid="tournament-edit"
              @click="$emit('edit')"
            />
            <VListItem
              v-if="$tournaments.isAllowedToCreateTemplate.value"
              :prepend-icon="mdiContentSave"
              :title="$t('pages.tournaments.admin.saveAsTemplate')"
              data-testid="tournament-save-as-template"
              @click="$emit('saveAsTemplate')"
            />
            <VListItem
              v-for="move in statusMoves"
              :key="move.status"
              :prepend-icon="move.icon"
              :title="$t(move.text)"
              :data-testid="`tournament-status-${move.status}`"
              @click="$emit('status', move.status)"
            />
            <VListItem
              v-if="canStart"
              :prepend-icon="mdiPlay"
              :title="$t('pages.tournaments.admin.start')"
              data-testid="tournament-start"
              @click="$emit('start')"
            />
            <VListItem
              v-if="canReset"
              :prepend-icon="mdiRestart"
              :title="$t('pages.tournaments.admin.reset')"
              data-testid="tournament-reset"
              @click="$emit('reset')"
            />
            <VListItem
              v-if="$tournaments.isAllowedToDelete.value"
              :prepend-icon="mdiDeleteOutline"
              :title="$t('form.delete')"
              base-color="error"
              data-testid="tournament-delete"
              @click="$emit('delete')"
            />
          </VList>
        </VMenu>
      </template>
    </LayoutWidgetPageHeader>

    <div class="tournament-header__meta">
      <VChip
        :color="tournamentStatusColors[tournament.status]"
        size="small"
        variant="tonal"
        data-testid="tournament-status"
      >
        {{ $t(`pages.tournaments.statuses.${tournament.status}`) }}
      </VChip>
      <span
        v-if="tournament.gameName"
        class="tournament-header__line"
        data-testid="tournament-game"
      >
        <VIcon :icon="mdiGamepadVariantOutline" size="small" />
        {{ tournament.gameName }}
      </span>
      <span class="tournament-header__line" data-testid="tournament-mode">
        <VIcon :icon="mdiTournament" size="small" />
        {{ $t(`pages.tournaments.modes.${tournament.mode}`) }}
      </span>
      <span class="tournament-header__line" data-testid="tournament-starts-at">
        <VIcon :icon="mdiClockOutline" size="small" />
        <time :datetime="tournament.startsAt">
          {{ $d(new Date(tournament.startsAt), 'dateDayTime') }}
        </time>
      </span>
      <span class="tournament-header__line" data-testid="tournament-teams">
        <VIcon :icon="mdiAccountGroupOutline" size="small" />
        <template v-if="tournament.maxTeams === null">
          {{ $t('pages.tournaments.teamCount', { n: details.teams.length }) }}
        </template>
        <template v-else>
          {{
            $t('pages.tournaments.teamCountMax', {
              n: details.teams.length,
              max: tournament.maxTeams,
            })
          }}
        </template>
      </span>
    </div>
    <p
      v-if="signUpHint"
      class="tournament-header__hint text-body-2 text-medium-emphasis"
      data-testid="tournament-sign-up-hint"
    >
      {{ $t(`pages.tournaments.teams.${signUpHint}`) }}
    </p>
  </header>
</template>

<script lang="ts" setup>
import {
  mdiAccountGroupOutline,
  mdiAccountPlus,
  mdiCheckCircleOutline,
  mdiChevronDown,
  mdiClockOutline,
  mdiCloseCircleOutline,
  mdiCog,
  mdiContentSave,
  mdiDeleteOutline,
  mdiGamepadVariantOutline,
  mdiLogout,
  mdiPencil,
  mdiPlay,
  mdiRestart,
  mdiTournament,
} from '@mdi/js'
import ButtonBack from '~/components/common/buttons/ButtonBack.vue'
import { tournamentStatusColors } from '~/components/pages/gaming/tournaments/tournamentLabels'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useUser from '~/composables/useUser'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStatusBodySchema } from '@repo/shared/src/api/gaming/tournaments/tournamentStatus.schema'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  details: TournamentDetails
  // the user's own sign-up or check-in is running, so its buttons wait for it
  isPending?: boolean
}

interface StatusMove {
  status: TournamentStatusBodySchema['status']
  text: string
  icon: string
}

const props = withDefaults(defineProps<Props>(), { isPending: false })
defineEmits<{
  edit: []
  saveAsTemplate: []
  delete: []
  status: [status: StatusMove['status']]
  start: []
  reset: []
  signUp: []
  leave: []
  checkIn: [checkedIn: boolean]
}>()

const $tournaments = useTournaments()
const { user } = useUser()

const tournament = computed(() => props.details.tournament)
const { DRAFT, REGISTRATION, CHECK_IN, RUNNING, DONE } = TournamentStatus

// The sign-ups are open, the teams and who is in them change
const isOpen = computed(
  () =>
    tournament.value.status === REGISTRATION ||
    tournament.value.status === CHECK_IN,
)
const isStarted = computed(
  () => tournament.value.status === RUNNING || tournament.value.status === DONE,
)

const ownTeam = computed(() =>
  props.details.teams.find((team) => team.id === props.details.ownTeamId),
)
const isOwnTeamCheckedIn = computed(
  () => ownTeam.value?.status === TournamentTeamStatus.CHECKED_IN,
)
const isFull = computed(
  () =>
    tournament.value.maxTeams !== null &&
    props.details.teams.length >= tournament.value.maxTeams,
)

const canSignUp = computed(
  () =>
    isOpen.value &&
    user.value.isLoggedIn &&
    props.details.ownTeamId === null &&
    $tournaments.isAllowedToSignUp.value &&
    !isFull.value,
)
// Why there is no button to sign up, for the ones who could sign up when the sign-ups are open
const signUpHint = computed(() => {
  if (!isOpen.value || props.details.ownTeamId !== null) {
    return null
  }
  if (!user.value.isLoggedIn) {
    return 'loginToSignUp'
  }
  if (!$tournaments.isAllowedToSignUp.value) {
    return 'noSignUpPermission'
  }
  return isFull.value ? 'tournamentFull' : null
})
const canLeave = computed(
  () =>
    isOpen.value &&
    Boolean(ownTeam.value) &&
    $tournaments.isAllowedToLeave.value,
)
const canCheckIn = computed(
  () =>
    tournament.value.status === CHECK_IN &&
    Boolean(ownTeam.value) &&
    $tournaments.isAllowedToCheckIn.value,
)

const canStart = computed(
  () => isOpen.value && $tournaments.isAllowedToStart.value,
)
const canReset = computed(
  () => isStarted.value && $tournaments.isAllowedToReset.value,
)

// The statuses before the start can be moved between freely, a tournament runs and ends through its start and results
const statusMoves = computed(() => {
  if (isStarted.value || !$tournaments.isAllowedToChangeStatus.value) {
    return []
  }
  const moves: StatusMove[] = [
    {
      status: DRAFT,
      text: 'pages.tournaments.admin.backToDraft',
      icon: mdiPencil,
    },
    {
      status: REGISTRATION,
      text: 'pages.tournaments.admin.openRegistration',
      icon: mdiAccountPlus,
    },
    {
      status: CHECK_IN,
      text: 'pages.tournaments.admin.openCheckIn',
      icon: mdiCheckCircleOutline,
    },
  ]
  return moves.filter((move) => move.status !== tournament.value.status)
})

const hasAdminActions = computed(
  () =>
    $tournaments.isAllowedToEdit.value ||
    $tournaments.isAllowedToCreateTemplate.value ||
    $tournaments.isAllowedToDelete.value ||
    statusMoves.value.length > 0 ||
    canStart.value ||
    canReset.value,
)
</script>

<style lang="scss" scoped>
.tournament-header__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-top: 4px;
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
}

.tournament-header__line {
  display: inline-flex;
  align-items: center;
  column-gap: 6px;
}

.tournament-header__hint {
  margin-top: 8px;
}
</style>
