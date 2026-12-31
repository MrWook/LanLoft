<template>
  <VRow>
    <VCol cols="12">
      <TournamentHeader
        :details="details"
        :is-pending="isPending(OWN_ACTION)"
        @edit="isEditDialogOpen = true"
        @save-as-template="isTemplateDialogOpen = true"
        @delete="askDelete"
        @status="onStatus"
        @start="askStart"
        @reset="askReset"
        @sign-up="onSignUp"
        @leave="askLeave"
        @check-in="onCheckIn"
      />
      <!-- in the column of the header, so a viewer without a match gets no empty row -->
      <TournamentNextMatch
        :details="details"
        class="mt-4"
        @select="openMatch"
      />
    </VCol>

    <VCol cols="12">
      <VTabs
        :model-value="activeTab"
        data-testid="tournament-tabs"
        @update:model-value="selectTab"
      >
        <VTab
          v-for="tab in tabs"
          :key="tab.name"
          :value="tab.name"
          :disabled="!tab.isEnabled"
          :aria-describedby="tab.isEnabled ? undefined : 'tournament-tabs-hint'"
          :data-testid="`tournament-tab-${tab.name}`"
        >
          {{ $t(`pages.tournaments.tabs.${tab.name}`) }}
        </VTab>
      </VTabs>
      <!-- why two of the tabs can't be opened yet -->
      <p
        v-if="!isStarted"
        id="tournament-tabs-hint"
        class="text-body-2 text-medium-emphasis mt-2"
        data-testid="tournament-tabs-hint"
      >
        {{ $t('pages.tournaments.tabs.notStartedHint') }}
      </p>
    </VCol>

    <VCol cols="12">
      <TournamentOverview v-if="activeTab === 'overview'" :details="details" />
      <TournamentTeams
        v-else-if="activeTab === 'teams'"
        :details="details"
        :is-own-pending="isPending(OWN_ACTION)"
        :is-check-in-pending="(team) => isPending(team.id)"
        @join="onJoin"
        @leave="askLeave"
        @rename="openRename"
        @kick="askKick"
        @add-team="openAddTeam"
        @edit-seeds="isSeedsDialogOpen = true"
        @remove-member="askRemoveMember"
        @remove-team="askRemoveTeam"
        @withdraw="askWithdraw"
        @add-member="openAddMember"
        @admin-check-in="onAdminCheckIn"
      />
      <TournamentMatches
        v-else-if="activeTab === 'matches'"
        :details="details"
        @select="openMatch"
      />
      <TournamentStandings v-else :details="details" />
    </VCol>

    <DialogTournament
      v-if="$tournaments.isAllowedToEdit.value"
      v-model="isEditDialogOpen"
      :data="tournament"
      @edit="refresh()"
    />
    <DialogTournamentTemplateName
      v-model="isTemplateDialogOpen"
      :title="$t('pages.tournaments.templates.saveHeader')"
      :initial-name="tournament.name"
      :submit="saveAsTemplate"
    />
    <DialogTournamentTeam
      v-model="isTeamDialogOpen"
      :tournament-id="tournament.id"
      :team-size="tournament.teamSize"
      :as-admin="teamDialog.asAdmin"
      :team="teamDialog.team"
      @save="refresh()"
    />
    <DialogTournamentMember
      v-model="isMemberDialogOpen"
      :tournament-id="tournament.id"
      :team-id="memberDialogTeamId"
      @save="refresh()"
    />
    <DialogTournamentSeeds
      v-model="isSeedsDialogOpen"
      :tournament-id="tournament.id"
      :teams="details.teams"
      @save="refresh()"
    />
    <DialogTournamentMatch
      v-model="isMatchDialogOpen"
      :details="details"
      :match="selectedMatch"
      @changed="refresh()"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="confirmDialogData?.title"
      :text="confirmDialogData?.text"
      :confirm-text="confirmDialogData?.confirmText"
      :confirm-color="confirmDialogData?.confirmColor"
      @confirm="onConfirm"
    />
  </VRow>
</template>

<script lang="ts" setup>
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogTournament from '~/components/dialogs/pages/DialogTournament.vue'
import DialogTournamentMatch from '~/components/dialogs/pages/DialogTournamentMatch.vue'
import DialogTournamentMember from '~/components/dialogs/pages/DialogTournamentMember.vue'
import DialogTournamentSeeds from '~/components/dialogs/pages/DialogTournamentSeeds.vue'
import DialogTournamentTemplateName from '~/components/dialogs/pages/DialogTournamentTemplateName.vue'
import DialogTournamentTeam from '~/components/dialogs/pages/DialogTournamentTeam.vue'
import TournamentHeader from '~/components/pages/gaming/tournaments/TournamentHeader.vue'
import TournamentMatches from '~/components/pages/gaming/tournaments/TournamentMatches.vue'
import TournamentNextMatch from '~/components/pages/gaming/tournaments/TournamentNextMatch.vue'
import TournamentOverview from '~/components/pages/gaming/tournaments/TournamentOverview.vue'
import TournamentStandings from '~/components/pages/gaming/tournaments/TournamentStandings.vue'
import TournamentTeams from '~/components/pages/gaming/tournaments/TournamentTeams.vue'
import { toTemplateBody } from '~/components/pages/gaming/tournaments/tournamentTemplate'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useSettings from '~/composables/useSettings'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import usePendingIds from '~/composables/utils/usePendingIds'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStatusBodySchema } from '@repo/shared/src/api/gaming/tournaments/tournamentStatus.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

type Member = TournamentDetailsTeam['members'][number]

interface Confirmation {
  title: string
  text: string
  confirmText: string
  confirmColor?: string
  // what happens once the user confirms
  action: () => Promise<unknown>
}

interface Props {
  details: TournamentDetails
  // the reload of the page, awaited after an action
  refresh: () => Promise<unknown>
}

const props = defineProps<Props>()

const $i18n = useI18n()
const route = useRoute()
const $tournaments = useTournaments()
const { settings } = useSettings()

const details = computed(() => props.details)
const tournament = computed(() => details.value.tournament)
const id = computed(() => tournament.value.id)
const refresh = async () => {
  await props.refresh()
}

useHead({
  title: computed(() => tournament.value.name),
})

// The tabs. The matches and the standings only exist once the tournament started.
const tabNames = ['overview', 'teams', 'matches', 'standings'] as const
type TabName = (typeof tabNames)[number]

const isStarted = computed(
  () =>
    tournament.value.status === TournamentStatus.RUNNING ||
    tournament.value.status === TournamentStatus.DONE,
)
const isEnabled = (tab: TabName) =>
  isStarted.value || (tab !== 'matches' && tab !== 'standings')
const tabs = computed(() =>
  tabNames.map((name) => ({ name, isEnabled: isEnabled(name) })),
)

const toTabName = (value: unknown): TabName | null => {
  const text: unknown = Array.isArray(value) ? value[0] : value
  return tabNames.find((name) => name === text) ?? null
}

// The tab of the address or of the click. Without one, or with one that is not there (yet), the matches are the first
// thing to see once the tournament runs, before that the overview.
const requestedTab = ref(toTabName(route.query.tab))
watch(
  () => route.query.tab,
  (tab) => {
    requestedTab.value = toTabName(tab)
  },
)
const activeTab = computed<TabName>(() => {
  if (requestedTab.value && isEnabled(requestedTab.value)) {
    return requestedTab.value
  }
  return isStarted.value ? 'matches' : 'overview'
})
const selectTab = (value: unknown) => {
  const tab = toTabName(value)
  if (!tab) {
    return
  }
  requestedTab.value = tab
  // no history entry per tab, the way back leaves the tournament
  void navigateTo({ query: { ...route.query, tab } }, { replace: true })
}

// Every action loads the tournament again once the backend took it. The live update arrives as well, but only for the
// ones who are connected.
const reloadAfter = async (request: Promise<unknown>) => {
  const result = await request
  if (result) {
    await refresh()
  }
}

// The actions without a confirmation send their request on the click, so a second click while the first runs would send
// it again: a second sign-up or join answers an error after the success, a check-in reloads twice. The user's own
// sign-up, join and check-in share one key, an admin's check-in is keyed by the team and the status by its own.
const OWN_ACTION = 'own'
const STATUS_ACTION = 'status'
const { isPending, run } = usePendingIds<number | string>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Confirmation>()
const ask = onDelete
const onConfirm = async (confirmation: Confirmation) => {
  await confirmation.action()
}

// the header
const isEditDialogOpen = ref(false)

// The template keeps the start as the minutes after the party's start, so a template of one party starts at the right
// time of the next
const isTemplateDialogOpen = ref(false)
const saveAsTemplate = async (name: string) => {
  return await $tournaments.apiTemplateCreate(
    toTemplateBody(tournament.value, name, settings.value.config.lanPartyStart),
  )
}

const setStatus = async (status: TournamentStatusBodySchema['status']) => {
  await run(STATUS_ACTION, () =>
    reloadAfter($tournaments.apiSetStatus(id.value, status)),
  )
}

// Back to draft hides the tournament from the attendees in the middle of their sign-up or check-in, so it is asked
// first. Opening the sign-up or the check-in is not.
const onStatus = async (status: TournamentStatusBodySchema['status']) => {
  if (status !== TournamentStatus.DRAFT) {
    await setStatus(status)
    return
  }
  ask({
    title: $i18n.t('pages.tournaments.admin.draftDialog.header'),
    text: $i18n.t('pages.tournaments.admin.draftDialog.text', {
      name: tournament.value.name,
    }),
    confirmText: $i18n.t('pages.tournaments.admin.draftDialog.confirm'),
    confirmColor: 'primary',
    action: async () => {
      await setStatus(status)
    },
  })
}

const askStart = () => {
  ask({
    title: $i18n.t('pages.tournaments.admin.startDialog.header'),
    text: $i18n.t('pages.tournaments.admin.startDialog.text', {
      name: tournament.value.name,
    }),
    confirmText: $i18n.t('pages.tournaments.admin.startDialog.confirm'),
    confirmColor: 'primary',
    action: async () => {
      await reloadAfter($tournaments.apiStart(id.value))
    },
  })
}

const askReset = () => {
  ask({
    title: $i18n.t('pages.tournaments.admin.resetDialog.header'),
    text: $i18n.t('pages.tournaments.admin.resetDialog.text', {
      name: tournament.value.name,
    }),
    confirmText: $i18n.t('pages.tournaments.admin.resetDialog.confirm'),
    action: async () => {
      await reloadAfter($tournaments.apiReset(id.value))
    },
  })
}

const askDelete = () => {
  ask({
    title: $i18n.t('pages.tournaments.admin.deleteDialog.header'),
    text: $i18n.t('pages.tournaments.admin.deleteDialog.text', {
      name: tournament.value.name,
    }),
    confirmText: $i18n.t('pages.tournaments.admin.deleteDialog.confirm'),
    action: async () => {
      // the tournament is gone, there is nothing to load again
      const isDeleted = await $tournaments.apiDelete(id.value)
      if (isDeleted) {
        await navigateTo('/gaming/tournaments')
      }
    },
  })
}

const askLeave = () => {
  ask({
    title: $i18n.t('pages.tournaments.teams.leaveDialog.header'),
    text: $i18n.t('pages.tournaments.teams.leaveDialog.text', {
      name: tournament.value.name,
    }),
    confirmText: $i18n.t('pages.tournaments.teams.leaveDialog.confirm'),
    action: async () => {
      await reloadAfter($tournaments.apiLeave(id.value))
    },
  })
}

// A single player has no team to name, which the backend does with their name. A team is named in a dialog.
const isTeamDialogOpen = ref(false)
const teamDialog = ref<{ asAdmin: boolean; team?: TournamentDetailsTeam }>({
  asAdmin: false,
})
const openTeamDialog = (asAdmin: boolean, team?: TournamentDetailsTeam) => {
  teamDialog.value = { asAdmin, team }
  isTeamDialogOpen.value = true
}

const onSignUp = async () => {
  if (tournament.value.teamSize === 1) {
    await run(OWN_ACTION, () => reloadAfter($tournaments.apiSignUp(id.value)))
    return
  }
  openTeamDialog(false)
}

const onCheckIn = async (checkedIn: boolean) => {
  await run(OWN_ACTION, () =>
    reloadAfter($tournaments.apiCheckIn(id.value, checkedIn)),
  )
}

// the teams
const onJoin = async (team: TournamentDetailsTeam) => {
  await run(OWN_ACTION, () =>
    reloadAfter($tournaments.apiJoinTeam(id.value, team.id)),
  )
}

// A captain renames through the route of the captain, who may only do that until the start. An admin renames any team.
const openRename = (team: TournamentDetailsTeam) => {
  openTeamDialog($tournaments.isAllowedToEditTeam.value, team)
}

const openAddTeam = () => {
  openTeamDialog(true)
}

// The captain removes through the route of the captain, an admin through the route of the admins
const askMemberRemoval = (
  team: TournamentDetailsTeam,
  member: Member,
  request: () => Promise<unknown>,
) => {
  ask({
    title: $i18n.t('pages.tournaments.teams.removeMemberDialog.header'),
    text: $i18n.t('pages.tournaments.teams.removeMemberDialog.text', {
      name: member.name,
      team: team.name,
    }),
    confirmText: $i18n.t('pages.tournaments.teams.removeMemberDialog.confirm'),
    action: async () => {
      await reloadAfter(request())
    },
  })
}
const askKick = (team: TournamentDetailsTeam, member: Member) => {
  askMemberRemoval(team, member, () =>
    $tournaments.apiKickMember(id.value, team.id, member.id),
  )
}
const askRemoveMember = (team: TournamentDetailsTeam, member: Member) => {
  askMemberRemoval(team, member, () =>
    $tournaments.apiAdminRemoveMember(id.value, member.id),
  )
}

const askRemoveTeam = (team: TournamentDetailsTeam) => {
  ask({
    title: $i18n.t('pages.tournaments.admin.removeTeamDialog.header'),
    text: $i18n.t('pages.tournaments.admin.removeTeamDialog.text', {
      name: team.name,
    }),
    confirmText: $i18n.t('pages.tournaments.admin.removeTeamDialog.confirm'),
    action: async () => {
      await reloadAfter($tournaments.apiAdminRemoveTeam(id.value, team.id))
    },
  })
}

// A team that drops out stays in the table with the rounds it played, and is no longer drawn
const askWithdraw = (team: TournamentDetailsTeam) => {
  ask({
    title: $i18n.t('pages.tournaments.admin.withdrawTeamDialog.header'),
    text: $i18n.t('pages.tournaments.admin.withdrawTeamDialog.text', {
      name: team.name,
    }),
    confirmText: $i18n.t('pages.tournaments.admin.withdrawTeamDialog.confirm'),
    action: async () => {
      await reloadAfter($tournaments.apiWithdrawTeam(id.value, team.id))
    },
  })
}

const onAdminCheckIn = async (
  team: TournamentDetailsTeam,
  checkedIn: boolean,
) => {
  await run(team.id, () =>
    reloadAfter(
      $tournaments.apiAdminEditTeam(id.value, team.id, { checkedIn }),
    ),
  )
}

const isMemberDialogOpen = ref(false)
const memberDialogTeamId = ref(0)
const openAddMember = (team: TournamentDetailsTeam) => {
  memberDialogTeamId.value = team.id
  isMemberDialogOpen.value = true
}

const isSeedsDialogOpen = ref(false)

// The dialog gets the match of the details, not the one that was clicked, so it follows a live update. A match that is
// gone (e.g. after a reset) is no match, and the dialog closes.
const isMatchDialogOpen = ref(false)
const selectedMatchId = ref<number | null>(null)
const selectedMatch = computed(
  () =>
    details.value.matches.find((match) => match.id === selectedMatchId.value) ??
    null,
)
const openMatch = (match: TournamentDetailsMatch) => {
  selectedMatchId.value = match.id
  isMatchDialogOpen.value = true
}
</script>
