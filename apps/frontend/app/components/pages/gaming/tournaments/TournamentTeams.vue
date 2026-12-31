<template>
  <div>
    <div
      v-if="canAddTeam || canEditSeeds"
      class="tournament-teams__toolbar"
      data-testid="teams-toolbar"
    >
      <VBtn
        v-if="canAddTeam"
        :prepend-icon="mdiPlus"
        variant="tonal"
        data-testid="teams-add-team"
        @click="$emit('addTeam')"
      >
        {{ $t('pages.tournaments.admin.addTeam') }}
      </VBtn>
      <VBtn
        v-if="canEditSeeds"
        :prepend-icon="mdiFormatListNumbered"
        variant="tonal"
        data-testid="teams-edit-seeds"
        @click="$emit('editSeeds')"
      >
        {{ $t('pages.tournaments.admin.seeds') }}
      </VBtn>
    </div>

    <LayoutWidget v-if="details.teams.length === 0" :enable-header="false">
      <template #widget-content>
        <div class="text-center" data-testid="teams-empty">
          <VIcon
            :icon="mdiAccountGroupOutline"
            size="64"
            color="grey-lighten-1"
            class="mb-4"
          />
          <div class="text-h6 text-grey-lighten-1">
            {{ $t('pages.tournaments.teams.noTeams') }}
          </div>
        </div>
      </template>
    </LayoutWidget>

    <section
      v-for="section in sections"
      :key="section.name"
      class="tournament-teams__section"
      :data-testid="section.testId"
    >
      <template v-if="section.name === 'notStarted'">
        <h2 class="tournament-teams__title">
          {{ $t('pages.tournaments.teams.notStarted') }}
        </h2>
        <p class="text-body-2 text-medium-emphasis mb-3">
          {{ $t('pages.tournaments.teams.notStartedHint') }}
        </p>
      </template>
      <LayoutWidgetGrid>
        <LayoutWidget
          v-for="team in section.teams"
          :key="team.id"
          :enable-content-actions="hasActions(team)"
          class="team-card"
          :class="{ 'team-card--own': team.id === details.ownTeamId }"
          data-testid="team-card"
        >
          <template #widget-header-text>
            <VToolbarTitle>
              <h3 class="widget-title" data-testid="team-name">
                {{ team.name }}
              </h3>
            </VToolbarTitle>
          </template>
          <template #widget-header-action>
            <VBtn
              v-if="canRename(team)"
              :icon="mdiPencil"
              :aria-label="$t('pages.tournaments.teams.rename')"
              :title="$t('pages.tournaments.teams.rename')"
              density="compact"
              variant="plain"
              data-testid="team-rename"
              @click="$emit('rename', team)"
            />
            <VBtn
              v-if="canRemoveTeam"
              :icon="mdiDeleteOutline"
              :aria-label="$t('pages.tournaments.admin.removeTeam')"
              :title="$t('pages.tournaments.admin.removeTeam')"
              density="compact"
              variant="plain"
              data-testid="team-remove"
              @click="$emit('removeTeam', team)"
            />
            <VBtn
              v-if="canWithdraw(team)"
              :icon="mdiFlagOutline"
              :aria-label="$t('pages.tournaments.admin.withdrawTeam')"
              :title="$t('pages.tournaments.admin.withdrawTeam')"
              density="compact"
              variant="plain"
              data-testid="team-withdraw"
              @click="$emit('withdraw', team)"
            />
          </template>
          <template #widget-content>
            <div class="team-card__chips">
              <VChip
                :color="teamStatusColors[team.status]"
                size="small"
                variant="tonal"
                data-testid="team-status"
              >
                {{ $t(`pages.tournaments.teamStatuses.${team.status}`) }}
              </VChip>
              <VChip
                v-if="team.seed !== null"
                size="small"
                variant="tonal"
                data-testid="team-seed"
              >
                {{ $t('pages.tournaments.teams.seed', { n: team.seed }) }}
              </VChip>
              <VChip
                v-if="team.members.length < details.tournament.minTeamSize"
                color="warning"
                size="small"
                variant="tonal"
                data-testid="team-incomplete"
              >
                {{ $t('pages.tournaments.teams.incomplete') }}
              </VChip>
              <VChip
                v-if="team.id === details.ownTeamId"
                color="primary"
                size="small"
                data-testid="team-own"
              >
                {{ $t('pages.tournaments.teams.ownTeam') }}
              </VChip>
            </div>
            <p
              class="text-body-2 text-medium-emphasis mt-3"
              data-testid="team-member-count"
            >
              {{
                $t('pages.tournaments.teams.members', {
                  n: team.members.length,
                  size: details.tournament.teamSize,
                })
              }}
            </p>
            <!-- said in the card, a title alone reaches neither a phone nor a screen reader -->
            <p
              v-if="team.members.length < details.tournament.minTeamSize"
              class="text-body-2 text-warning mt-1"
              data-testid="team-incomplete-hint"
            >
              {{
                $t('pages.tournaments.teams.incompleteHint', {
                  min: details.tournament.minTeamSize,
                })
              }}
            </p>
            <ul class="team-card__members">
              <li
                v-for="member in team.members"
                :key="member.id"
                class="team-card__member"
                data-testid="team-member"
              >
                <VIcon
                  :icon="member.isGuest ? mdiAccountOutline : mdiAccount"
                  size="small"
                />
                <span class="team-card__member-name">{{ member.name }}</span>
                <!-- a guest has no account, so no presence -->
                <PresenceDot
                  v-if="member.userId !== null"
                  :user-id="member.userId"
                />
                <VChip
                  v-if="member.isCaptain"
                  :prepend-icon="mdiCrown"
                  size="x-small"
                  variant="tonal"
                  data-testid="team-captain"
                >
                  {{ $t('pages.tournaments.teams.captain') }}
                </VChip>
                <VChip
                  v-if="member.isGuest"
                  size="x-small"
                  variant="tonal"
                  data-testid="team-guest"
                >
                  {{ $t('pages.tournaments.teams.guest') }}
                </VChip>
                <VBtn
                  v-if="getMemberAction(team, member) === 'removeMember'"
                  :icon="mdiAccountRemoveOutline"
                  :aria-label="$t('pages.tournaments.admin.removeMember')"
                  :title="$t('pages.tournaments.admin.removeMember')"
                  density="compact"
                  variant="plain"
                  data-testid="team-remove-member"
                  @click="$emit('removeMember', team, member)"
                />
                <VBtn
                  v-else-if="getMemberAction(team, member) === 'kick'"
                  :icon="mdiAccountRemoveOutline"
                  :aria-label="$t('pages.tournaments.teams.kick')"
                  :title="$t('pages.tournaments.teams.kick')"
                  density="compact"
                  variant="plain"
                  data-testid="team-kick"
                  @click="$emit('kick', team, member)"
                />
              </li>
            </ul>
          </template>
          <template #widget-content-action>
            <VBtn
              v-if="canJoin(team)"
              :prepend-icon="mdiAccountPlusOutline"
              color="primary"
              variant="tonal"
              :loading="isOwnPending"
              :disabled="isOwnPending"
              data-testid="team-join"
              @click="$emit('join', team)"
            >
              {{ $t('pages.tournaments.teams.join') }}
            </VBtn>
            <span
              v-else-if="isFullForJoining(team)"
              class="team-card__full text-body-2 text-medium-emphasis"
              data-testid="team-full"
            >
              {{ $t('pages.tournaments.teams.teamFull') }}
            </span>
            <VBtn
              v-if="canAddMember(team)"
              :prepend-icon="mdiAccountPlusOutline"
              variant="text"
              data-testid="team-add-member"
              @click="$emit('addMember', team)"
            >
              {{ $t('pages.tournaments.admin.addMember') }}
            </VBtn>
            <!-- at the end of the row, also when they wrap onto a row of their own -->
            <span class="team-card__end-actions">
              <VBtn
                v-if="canCheckInTeam(team)"
                :prepend-icon="
                  isCheckedIn(team)
                    ? mdiCloseCircleOutline
                    : mdiCheckCircleOutline
                "
                variant="text"
                :loading="isCheckInPending(team)"
                :disabled="isCheckInPending(team)"
                data-testid="team-check-in"
                @click="$emit('adminCheckIn', team, !isCheckedIn(team))"
              >
                {{
                  $t(
                    isCheckedIn(team)
                      ? 'pages.tournaments.teams.checkOut'
                      : 'pages.tournaments.teams.checkIn',
                  )
                }}
              </VBtn>
              <VBtn
                v-if="canLeave(team)"
                :prepend-icon="mdiLogout"
                variant="text"
                :disabled="isOwnPending"
                data-testid="team-leave"
                @click="$emit('leave')"
              >
                {{ $t('pages.tournaments.teams.leave') }}
              </VBtn>
            </span>
          </template>
        </LayoutWidget>
      </LayoutWidgetGrid>
    </section>
  </div>
</template>

<script lang="ts" setup>
import {
  mdiAccount,
  mdiAccountGroupOutline,
  mdiAccountOutline,
  mdiAccountPlusOutline,
  mdiAccountRemoveOutline,
  mdiCheckCircleOutline,
  mdiCloseCircleOutline,
  mdiCrown,
  mdiDeleteOutline,
  mdiFlagOutline,
  mdiFormatListNumbered,
  mdiLogout,
  mdiPencil,
  mdiPlus,
} from '@mdi/js'
import PresenceDot from '~/components/PresenceDot.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import { teamStatusColors } from '~/components/pages/gaming/tournaments/tournamentLabels'
import { sortTeamsBySeed } from '~/components/pages/gaming/tournaments/tournamentTeamOrder'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useUser from '~/composables/useUser'
import type {
  TournamentDetails,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStage,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

type Member = TournamentDetailsTeam['members'][number]

interface Props {
  details: TournamentDetails
  // the user's own join is running, so the buttons of their membership wait for it
  isOwnPending?: boolean
  // an admin's check-in of the team is running
  isCheckInPending?: (team: TournamentDetailsTeam) => boolean
}

const props = withDefaults(defineProps<Props>(), {
  isOwnPending: false,
  isCheckInPending: () => false,
})
defineEmits<{
  join: [team: TournamentDetailsTeam]
  leave: []
  rename: [team: TournamentDetailsTeam]
  kick: [team: TournamentDetailsTeam, member: Member]
  addTeam: []
  editSeeds: []
  removeMember: [team: TournamentDetailsTeam, member: Member]
  removeTeam: [team: TournamentDetailsTeam]
  withdraw: [team: TournamentDetailsTeam]
  addMember: [team: TournamentDetailsTeam]
  adminCheckIn: [team: TournamentDetailsTeam, checkedIn: boolean]
}>()

const $tournaments = useTournaments()
const { user } = useUser()

// The teams that play (or may still play) and the ones the start left out
const sections = computed(() => {
  const teams = sortTeamsBySeed(props.details.teams)
  const isNotStarted = (team: TournamentDetailsTeam) =>
    team.status === TournamentTeamStatus.NOT_STARTED
  return [
    {
      name: 'playing',
      testId: 'teams-playing',
      teams: teams.filter((team) => !isNotStarted(team)),
    },
    {
      name: 'notStarted',
      testId: 'teams-not-started',
      teams: teams.filter(isNotStarted),
    },
  ].filter((section) => section.teams.length > 0)
})

const status = computed(() => props.details.tournament.status)
const teamSize = computed(() => props.details.tournament.teamSize)
const maxTeams = computed(() => props.details.tournament.maxTeams)

// The sign-ups are open: attendees change their teams, admins check teams in
const isOpen = computed(
  () =>
    status.value === TournamentStatus.REGISTRATION ||
    status.value === TournamentStatus.CHECK_IN,
)
// Admins change the teams from the draft on
const isBeforeStart = computed(
  () => isOpen.value || status.value === TournamentStatus.DRAFT,
)
const isFull = computed(
  () => maxTeams.value !== null && props.details.teams.length >= maxTeams.value,
)

const canAddTeam = computed(
  () =>
    isBeforeStart.value &&
    !isFull.value &&
    $tournaments.isAllowedToManageTeams.value,
)
const canEditSeeds = computed(
  () =>
    isBeforeStart.value &&
    props.details.teams.length > 0 &&
    $tournaments.isAllowedToEditSeeds.value,
)
const canRemoveTeam = computed(
  () => isBeforeStart.value && $tournaments.isAllowedToRemoveTeam.value,
)

// A team drops out of a running Swiss tournament only during its rounds: the top cut is a bracket, where a team that
// stops playing loses its match instead
const canWithdraw = (team: TournamentDetailsTeam) =>
  props.details.tournament.mode === TournamentMode.SWISS &&
  status.value === TournamentStatus.RUNNING &&
  team.status === TournamentTeamStatus.PLAYING &&
  !props.details.matches.some(
    (match) => match.stage === TournamentMatchStage.PLAYOFFS,
  ) &&
  $tournaments.isAllowedToWithdraw.value

const hasFreeSlot = (team: TournamentDetailsTeam) =>
  team.members.length < teamSize.value
const isCaptainOf = (team: TournamentDetailsTeam) =>
  user.value.userId !== null &&
  team.members.some(
    (member) => member.isCaptain && member.userId === user.value.userId,
  )

// Joining: a user without a team, in a tournament of teams, while the sign-ups are open
const canJoinATeam = computed(
  () =>
    isOpen.value &&
    user.value.isLoggedIn &&
    props.details.ownTeamId === null &&
    teamSize.value > 1 &&
    $tournaments.isAllowedToJoinTeam.value,
)
const canJoin = (team: TournamentDetailsTeam) =>
  canJoinATeam.value && hasFreeSlot(team)
const isFullForJoining = (team: TournamentDetailsTeam) =>
  canJoinATeam.value && !hasFreeSlot(team)

const canLeave = (team: TournamentDetailsTeam) =>
  isOpen.value &&
  team.id === props.details.ownTeamId &&
  $tournaments.isAllowedToLeave.value

// An admin renames a team in every status, its captain until the start. A single player has no team name to pick, it
// is their own.
const canRename = (team: TournamentDetailsTeam) =>
  $tournaments.isAllowedToEditTeam.value ||
  (isOpen.value &&
    teamSize.value > 1 &&
    isCaptainOf(team) &&
    $tournaments.isAllowedToRenameTeam.value)

const canAddMember = (team: TournamentDetailsTeam) =>
  isBeforeStart.value &&
  hasFreeSlot(team) &&
  $tournaments.isAllowedToAddMember.value

const isCheckedIn = (team: TournamentDetailsTeam) =>
  team.status === TournamentTeamStatus.CHECKED_IN
const canCheckInTeam = (team: TournamentDetailsTeam) =>
  isOpen.value &&
  $tournaments.isAllowedToEditTeam.value &&
  (team.status === TournamentTeamStatus.REGISTERED || isCheckedIn(team))

// An admin removes every member, the captain the others (they leave to go themself)
const getMemberAction = (team: TournamentDetailsTeam, member: Member) => {
  if (isBeforeStart.value && $tournaments.isAllowedToRemoveMember.value) {
    return 'removeMember'
  }
  if (
    isOpen.value &&
    isCaptainOf(team) &&
    member.userId !== user.value.userId &&
    $tournaments.isAllowedToKick.value
  ) {
    return 'kick'
  }
  return null
}

const hasActions = (team: TournamentDetailsTeam) =>
  canJoin(team) ||
  isFullForJoining(team) ||
  canLeave(team) ||
  canAddMember(team) ||
  canCheckInTeam(team)
</script>

<style lang="scss" scoped>
.tournament-teams__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.tournament-teams__section + .tournament-teams__section {
  margin-top: 24px;
}

.tournament-teams__title {
  margin: 0 0 4px;
  font-size: 1.125rem;
  font-weight: 600;
}

// An admin's buttons of a team that misses players don't fit into one row of a narrow card
.team-card :deep(.v-card-actions) {
  flex-wrap: wrap;
}

.team-card--own {
  outline: 2px solid rgb(var(--v-theme-primary));
}

// in line with the text of the card, which a button has as its padding
.team-card__full {
  padding-inline: 8px;
}

.team-card__end-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-inline-start: auto;
}

.team-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.team-card__members {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.team-card__member {
  display: flex;
  align-items: center;
  column-gap: 8px;
  min-height: 32px;
}

.team-card__member-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
