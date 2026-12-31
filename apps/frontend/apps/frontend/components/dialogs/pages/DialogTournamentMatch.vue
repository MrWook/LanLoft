<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.tournaments.match.header')"
    :btn-primary-show="hasForm"
    :btn-primary-text="$t(submitKey)"
    :btn-secondary-text="$t('form.close')"
    :is-loading="isSaving"
    @save="onSubmit"
  >
    <template #default>
      <template v-if="match">
        <div class="match-dialog__meta">
          <span class="text-subtitle-1" data-testid="match-dialog-round">
            {{ $t(round.key, round.params ?? {}) }}
          </span>
          <VChip
            :color="matchStatusColors[match.status]"
            size="small"
            variant="tonal"
            data-testid="match-dialog-status"
          >
            {{ $t(`pages.tournaments.matchStatuses.${match.status}`) }}
          </VChip>
        </div>
        <p
          v-if="reportedByName !== null"
          class="text-body-2 text-medium-emphasis mb-2"
          data-testid="match-dialog-reported-by"
        >
          {{
            $t('pages.tournaments.match.reportedBy', { name: reportedByName })
          }}
        </p>

        <section class="match-dialog__section">
          <h3 class="text-subtitle-2 mb-2">
            {{
              $t(
                `pages.tournaments.match.${hasResult || hasForm ? 'result' : 'teams'}`,
              )
            }}
          </h3>

          <div v-if="hasForm" data-testid="match-dialog-form">
            <div
              v-for="team in matchTeams"
              :key="team.teamId"
              class="match-dialog__fields"
            >
              <VSelect
                v-if="isRankKind"
                :model-value="entryOf(team.teamId).rank"
                :items="rankOptions"
                :label="
                  $t('pages.tournaments.match.rankOf', {
                    name: nameOf(team.teamId),
                  })
                "
                density="compact"
                hide-details
                @update:model-value="setRank(team.teamId, $event)"
              />
              <VTextField
                :model-value="entryOf(team.teamId).score"
                type="number"
                inputmode="numeric"
                :label="
                  $t('pages.tournaments.match.scoreOf', {
                    name: nameOf(team.teamId),
                  })
                "
                density="compact"
                hide-details
                @update:model-value="setScore(team.teamId, $event)"
              />
            </div>
            <VAlert
              v-if="hasSubmitted && 'problem' in evaluation"
              type="error"
              variant="tonal"
              density="compact"
              class="mt-2"
              data-testid="match-dialog-problem"
            >
              {{ $t(evaluation.problem.key, evaluation.problem.params ?? {}) }}
            </VAlert>
          </div>
          <ul v-else class="match-dialog__teams">
            <li
              v-for="team in matchTeams"
              :key="team.teamId"
              class="match-dialog__team"
              :class="{
                'match-dialog__team--own': team.teamId === details.ownTeamId,
              }"
              data-testid="match-dialog-team"
            >
              <span class="match-dialog__name">
                {{
                  nameOf(team.teamId) ??
                  $t('pages.tournaments.match.unknownTeam')
                }}
              </span>
              <span
                v-if="isRankKind && team.rank !== null"
                data-testid="match-dialog-rank"
              >
                {{ team.rank }}.
              </span>
              <span v-if="team.score !== null" data-testid="match-dialog-score">
                {{ team.score }}
              </span>
            </li>
          </ul>
        </section>

        <p
          v-for="hint in hints"
          :key="hint"
          class="text-body-2 text-medium-emphasis mt-3"
          data-testid="match-dialog-hint"
        >
          {{ $t(`pages.tournaments.match.${hint}`) }}
        </p>

        <div v-if="canConfirm || canDispute" class="match-dialog__actions">
          <VBtn
            v-if="canDispute"
            color="error"
            variant="text"
            :disabled="isSaving"
            @click="askDispute(match)"
          >
            {{ $t('pages.tournaments.match.dispute') }}
          </VBtn>
          <VBtn
            v-if="canConfirm"
            color="primary"
            :disabled="isSaving"
            @click="onConfirm"
          >
            {{ $t('pages.tournaments.match.confirm') }}
          </VBtn>
        </div>

        <section v-if="!match.isBye" class="match-dialog__section mt-4">
          <h3 class="text-subtitle-2 mb-2">
            {{ $t('pages.tournaments.match.server') }}
          </h3>
          <div v-if="match.server" class="match-dialog__server">
            <span data-testid="match-dialog-address">
              {{ match.server.address }}
            </span>
            <CopyToClipboard :model-value="match.server.address" />
          </div>
          <span v-else class="text-medium-emphasis">
            {{ $t('pages.tournaments.match.noServer') }}
          </span>
          <div v-if="canSetServer" class="match-dialog__server-form">
            <VSelect
              v-model="serverId"
              :items="serverOptions"
              :label="$t('pages.tournaments.match.server')"
              :loading="isLoadingServers"
              density="compact"
              hide-details
              clearable
            />
            <VBtn
              color="primary"
              :disabled="isSaving || serverId === (match.server?.id ?? null)"
              @click="onSaveServer"
            >
              {{ $t('form.save') }}
            </VBtn>
          </div>
        </section>

        <!-- asked from this dialog, so it opens on top of it -->
        <DialogConfirm
          v-model="isDisputeDialogOpen"
          :data="disputeDialogData"
          :title="$t('pages.tournaments.match.disputeDialog.header')"
          :text="$t('pages.tournaments.match.disputeDialog.text')"
          :confirm-text="$t('pages.tournaments.match.disputeDialog.confirm')"
          @confirm="onDispute"
        />
      </template>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import {
  matchLabel,
  matchStatusColors,
  type TournamentLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import useGameServers from '~/composables/pages/gaming/useGameServers'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { type ListGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import {
  type TournamentDetails,
  type TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { type ReportResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import { getResultKind } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// What a player or an admin does with a match: report, confirm or dispute a result, enter it, pick the server. The
// page hands down the match of its details, so the dialog follows the live updates.
interface Props {
  modelValue: boolean
  details: TournamentDetails
  match: TournamentDetailsMatch | null
}

// What the fields of a team hold. The score is the text of the field, an empty one is no score.
interface Entry {
  score: string
  rank: number | null
}

type Evaluation =
  { teams: ReportResultBodySchema['teams'] } | { problem: TournamentLabel }

const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'changed'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $tournaments = useTournaments()

const tournamentId = computed(() => props.details.tournament.id)
const matchTeams = computed(() =>
  [...(props.match?.teams ?? [])].sort((a, b) => a.slot - b.slot),
)
const nameOf = (teamId: number) =>
  props.details.teams.find((team) => team.id === teamId)?.name ?? null
const isGuestTeam = (teamId: number) =>
  props.details.teams
    .find((team) => team.id === teamId)
    ?.members.every((member) => member.isGuest) ?? false

const round = computed(() =>
  props.match ? matchLabel(props.match, props.details.matches) : { key: '' },
)

// Who is who in the match
const ownTeamId = computed(() => props.details.ownTeamId)
const isMember = computed(
  () =>
    ownTeamId.value !== null &&
    matchTeams.value.some(({ teamId }) => teamId === ownTeamId.value),
)
const isReportedByOwnTeam = computed(() => {
  const { match } = props
  return (
    isMember.value &&
    match?.status === REPORTED &&
    match.reportedByTeamId === ownTeamId.value
  )
})
const reportedByName = computed(() => {
  const { match } = props
  const isReported = match?.status === REPORTED || match?.status === DISPUTED
  if (!isReported || match.reportedByTeamId === null) {
    return null
  }
  return nameOf(match.reportedByTeamId) ?? '?'
})
// The teams that can confirm have no user to do it when they are all guests, an admin does
const isWaitingForGuests = computed(() => {
  const { match } = props
  if (match?.status !== REPORTED || match.reportedByTeamId === null) {
    return false
  }
  const others = matchTeams.value.filter(
    ({ teamId }) => teamId !== match.reportedByTeamId,
  )
  return others.length > 0 && others.every(({ teamId }) => isGuestTeam(teamId))
})

// What the user can do. A bye takes no result, a match waiting for its teams has none to report.
const canSetResult = computed(
  () =>
    !props.match?.isBye &&
    $tournaments.isAllowedToSetResult.value &&
    [READY, REPORTED, DISPUTED, DONE].includes(props.match?.status ?? PENDING),
)
const canReport = computed(
  () =>
    !props.match?.isBye &&
    isMember.value &&
    $tournaments.isAllowedToReport.value &&
    (props.match?.status === READY || isReportedByOwnTeam.value),
)
// An admin who plays enters the result as an admin, there is one form
const hasForm = computed(() => canSetResult.value || canReport.value)
const isAnotherTeamsReport = computed(
  () =>
    !props.match?.isBye &&
    isMember.value &&
    props.match?.status === REPORTED &&
    !isReportedByOwnTeam.value,
)
const canConfirm = computed(
  () => isAnotherTeamsReport.value && $tournaments.isAllowedToConfirm.value,
)
const canDispute = computed(
  () => isAnotherTeamsReport.value && $tournaments.isAllowedToDispute.value,
)

// A bye is not played, so it has no server
const canSetServer = computed(
  () => !props.match?.isBye && $tournaments.isAllowedToSetServer.value,
)

const submitKey = computed(() => {
  if (canSetResult.value) {
    return 'pages.tournaments.match.setResult'
  }
  return props.match?.status === REPORTED
    ? 'pages.tournaments.match.correctReport'
    : 'pages.tournaments.match.report'
})

// The result
const resultKind = computed(() =>
  getResultKind(
    props.details.tournament.mode,
    props.details.tournament.settings,
  ),
)
const isRankKind = computed(
  () =>
    resultKind.value === TournamentResultKind.RANK ||
    resultKind.value === TournamentResultKind.RANK_POINTS,
)
const hasResult = computed(() =>
  matchTeams.value.some(({ score, rank }) => score !== null || rank !== null),
)
const rankOptions = computed(() =>
  Array.from({ length: matchTeams.value.length }, (_, index) => index + 1),
)

const formHints: Record<TournamentResultKind, string[]> = {
  [TournamentResultKind.SCORE]: ['scoreHint'],
  [TournamentResultKind.IN_GAME_SCORE]: ['scoreHint'],
  [TournamentResultKind.RANK]: ['rankHint'],
  [TournamentResultKind.RANK_POINTS]: ['rankHint', 'rankPointsHint'],
}

const hints = computed(() => {
  const { match } = props
  if (!match) {
    return []
  }
  if (match.isBye) {
    return ['bye']
  }
  if (match.status === PENDING) {
    return ['pendingHint']
  }
  const keys: string[] = []
  if (hasForm.value) {
    keys.push(...formHints[resultKind.value])
  }
  if (match.status === REPORTED) {
    if (
      isWaitingForGuests.value &&
      (isReportedByOwnTeam.value || canSetResult.value)
    ) {
      keys.push('guestsHint')
    } else if (isReportedByOwnTeam.value) {
      keys.push('waitingForConfirmation')
    }
  }
  if (match.status === DISPUTED) {
    keys.push(canSetResult.value ? 'decideHint' : 'disputedHint')
  }
  return keys
})
// The form. It is filled when the dialog opens, which keeps a live update from taking the text from under the fingers
// of whoever types: a match that is new while the dialog is open leaves it alone.
const entries = ref<Record<number, Entry>>({})
const emptyEntry: Entry = { score: '', rank: null }
const entryOf = (teamId: number): Entry => entries.value[teamId] ?? emptyEntry
const setScore = (teamId: number, score: string) => {
  entries.value[teamId] = { ...entryOf(teamId), score }
}
const setRank = (teamId: number, rank: number | null) => {
  entries.value[teamId] = { ...entryOf(teamId), rank }
}
const serverId = ref<number | null>(null)
const hasSubmitted = ref(false)

const fill = () => {
  entries.value = Object.fromEntries(
    (props.match?.teams ?? []).map(({ teamId, score, rank }) => [
      teamId,
      { score: score === null ? '' : String(score), rank },
    ]),
  )
  serverId.value = props.match?.server?.id ?? null
  hasSubmitted.value = false
}

// null for anything but a whole number
const parseInteger = (text: string): number | null => {
  return /^-?\d+$/.test(text.trim()) ? Number(text) : null
}

// What the backend makes of a result (normalizeResult), so a result it refuses is refused here
const evaluate = (): Evaluation => {
  const { match } = props
  const required = {
    problem: { key: 'pages.tournaments.match.validation.required' },
  }
  const isScoreRequired = !isRankKind.value
  const min =
    resultKind.value === TournamentResultKind.IN_GAME_SCORE
      ? -TOURNAMENT_SCORE_LIMIT
      : 0
  const range = {
    problem: {
      key: 'pages.tournaments.match.validation.range',
      params: { min, max: TOURNAMENT_SCORE_LIMIT },
    },
  }
  const teams: ReportResultBodySchema['teams'] = []

  for (const { teamId } of matchTeams.value) {
    const entry = entryOf(teamId)
    let score: number | null = null
    if (entry.score.trim() !== '') {
      score = parseInteger(entry.score)
      if (score === null || score < min || score > TOURNAMENT_SCORE_LIMIT) {
        return range
      }
    } else if (isScoreRequired) {
      return required
    }
    if (isRankKind.value && entry.rank === null) {
      return required
    }
    teams.push({ teamId, score, rank: isRankKind.value ? entry.rank : null })
  }

  if (
    resultKind.value === TournamentResultKind.RANK &&
    new Set(teams.map(({ rank }) => rank)).size !== teams.length
  ) {
    return { problem: { key: 'pages.tournaments.match.validation.rankUnique' } }
  }

  if (resultKind.value === TournamentResultKind.SCORE) {
    const best = Math.max(...teams.map(({ score }) => score!))
    const isDraw = teams.filter(({ score }) => score === best).length > 1
    const isDrawAllowed =
      match?.stage === TournamentMatchStage.GROUP ||
      props.details.tournament.mode === TournamentMode.ROUND_ROBIN
    if (isDraw && !isDrawAllowed) {
      return { problem: { key: 'pages.tournaments.match.validation.noDraw' } }
    }
  }
  return { teams }
}
const evaluation = computed(evaluate)

// The game servers are loaded once an admin opens the dialog, not with every tournament page
const $gameServers = useGameServers()
const servers = ref<ListGameServerPayloadSchema>([])
const isLoadingServers = ref(false)
const loadServers = async () => {
  if (isLoadingServers.value) {
    return
  }
  isLoadingServers.value = true
  servers.value = await $gameServers.apiList()
  isLoadingServers.value = false
}
// The server of the match is an option while the list is not there yet, or no longer has it
const serverOptions = computed(() => {
  const options: {
    title: string
    value: number
    props?: { subtitle: string }
  }[] = servers.value.map(({ id, ip, port, gameName }) => ({
    title: `${ip}:${port}`,
    value: id,
    props: { subtitle: gameName },
  }))
  const current = props.match?.server
  if (current && !options.some(({ value }) => value === current.id)) {
    options.unshift({ title: current.address, value: current.id })
  }
  return options
})

fill()
watch(
  isDialogOpen,
  (isOpen) => {
    if (!isOpen) {
      return
    }
    // whatever was left in the form when the dialog closed is not what the match has
    fill()
    if (canSetServer.value) {
      void loadServers()
    }
  },
  { immediate: true },
)
watch(
  () => props.match,
  (match) => {
    if (!match) {
      // e.g. a reset took the matches away
      if (isDialogOpen.value) {
        isDialogOpen.value = false
      }
      return
    }
    if (!isDialogOpen.value) {
      fill()
    }
  },
)

// Every request tells the page and closes the dialog once the backend took it, a failure leaves the dialog as it is
const isSaving = ref(false)
const run = async (request: () => Promise<unknown>) => {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  try {
    if (await request()) {
      $emit('changed')
      isDialogOpen.value = false
    }
  } finally {
    isSaving.value = false
  }
}

const onSubmit = async () => {
  const { match } = props
  if (!match || !hasForm.value) {
    return
  }
  hasSubmitted.value = true
  const result = evaluation.value
  if ('problem' in result) {
    return
  }
  await run(() =>
    canSetResult.value
      ? $tournaments.apiSetResult(tournamentId.value, match.id, result.teams)
      : $tournaments.apiReport(tournamentId.value, match.id, result.teams),
  )
}

const onConfirm = async () => {
  const { match } = props
  if (match) {
    await run(() => $tournaments.apiConfirm(tournamentId.value, match.id))
  }
}

const {
  isConfirmDialogOpen: isDisputeDialogOpen,
  confirmDialogData: disputeDialogData,
  onDelete: askDispute,
} = useConfirmationDialog<TournamentDetailsMatch>()
const onDispute = async (match: TournamentDetailsMatch) => {
  await run(() => $tournaments.apiDispute(tournamentId.value, match.id))
}

const onSaveServer = async () => {
  const { match } = props
  if (match) {
    await run(() =>
      $tournaments.apiSetServer(tournamentId.value, match.id, serverId.value),
    )
  }
}
</script>

<style lang="scss" scoped>
.match-dialog__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 8px;
}

.match-dialog__teams {
  margin: 0;
  padding: 0;
  list-style: none;
}

.match-dialog__team {
  display: flex;
  align-items: center;
  column-gap: 12px;
  min-height: 32px;
  padding: 0 8px;
}

.match-dialog__team--own {
  background: rgba(var(--v-theme-primary), 0.16);
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-primary));
}

.match-dialog__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

// A team's fields next to each other as long as they fit
.match-dialog__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;

  & + & {
    margin-top: 12px;
  }
}

.match-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}

.match-dialog__server {
  display: flex;
  align-items: center;
  column-gap: 4px;
  overflow-wrap: anywhere;
}

.match-dialog__server-form {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}
</style>
