<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="title"
    :btn-primary-show="isFormShown"
    :btn-primary-text="$t(submitKey)"
    :btn-secondary-text="$t('form.close')"
    :is-loading="isSaving"
    @save="onSubmit"
  >
    <template #default>
      <template v-if="match">
        <div class="match-dialog__meta">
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
        <!-- the answer to the report, above the form an admin who plays enters a result of their own with -->
        <div v-if="canConfirm || canDispute" class="match-dialog__report">
          <div class="match-dialog__actions">
            <VBtn
              v-if="canConfirm"
              color="primary"
              :disabled="isSaving || isResultTouched"
              @click="onConfirm"
            >
              {{ $t('pages.tournaments.match.confirm') }}
            </VBtn>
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
              v-if="isAnswerFirst && !isFormShown"
              variant="text"
              :disabled="isSaving"
              data-testid="match-dialog-correct"
              @click="isCorrecting = true"
            >
              {{ $t('pages.tournaments.match.correctResult') }}
            </VBtn>
          </div>
          <p
            v-if="canConfirm && isResultTouched"
            class="text-body-2 text-medium-emphasis mt-2"
            data-testid="match-dialog-confirm-hint"
          >
            {{
              $t('pages.tournaments.match.confirmTouchedHint', {
                button: $t(submitKey),
              })
            }}
          </p>
        </div>

        <section class="match-dialog__section">
          <h3 class="text-subtitle-2 mb-2">
            {{
              $t(
                `pages.tournaments.match.${hasResult || isFormShown ? 'result' : 'teams'}`,
              )
            }}
          </h3>

          <div v-if="isFormShown" data-testid="match-dialog-form">
            <!-- the name above the fields, since a label on a phone cuts it. The fields carry it for a screen reader: their
            aria-label names the team, and the aria-labelledby that Vuetify points at the short label would win over it. -->
            <div
              v-for="team in matchTeams"
              :key="team.teamId"
              class="match-dialog__entry"
            >
              <div
                class="match-dialog__entry-name text-body-2 font-weight-medium"
                aria-hidden="true"
              >
                {{ teamName(team.teamId) }}
              </div>
              <div class="match-dialog__fields">
                <VSelect
                  v-if="hasRanks"
                  :model-value="entryOf(team.teamId).rank"
                  :items="rankOptions"
                  :label="$t('pages.tournaments.match.rank')"
                  :aria-label="
                    $t('pages.tournaments.match.rankOf', {
                      name: teamName(team.teamId),
                    })
                  "
                  :aria-labelledby="undefined"
                  density="compact"
                  hide-details
                  @update:model-value="setRank(team.teamId, $event)"
                />
                <VTextField
                  :model-value="entryOf(team.teamId).score"
                  type="number"
                  inputmode="numeric"
                  :label="$t('pages.tournaments.match.score')"
                  :aria-label="
                    $t('pages.tournaments.match.scoreOf', {
                      name: teamName(team.teamId),
                    })
                  "
                  :aria-labelledby="undefined"
                  density="compact"
                  hide-details
                  @update:model-value="setScore(team.teamId, $event)"
                />
              </div>
            </div>
            <VAlert
              v-if="hasSubmitted && evaluation && 'problem' in evaluation"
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
                {{ teamName(team.teamId) }}
              </span>
              <NuxtLink
                v-if="team.seat"
                :to="seatLink(team.seat.id)"
                class="text-caption"
                data-testid="match-dialog-seat"
              >
                {{
                  $t('pages.tournaments.match.captainAt', {
                    seat: team.seat.label,
                  })
                }}
              </NuxtLink>
              <span
                v-if="hasRanks && team.rank !== null"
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
              :model-value="serverId"
              :items="serverOptions"
              :label="$t('pages.tournaments.match.server')"
              :loading="isLoadingServers"
              density="compact"
              hide-details
              clearable
              @update:model-value="setServer"
            />
            <VBtn
              color="primary"
              variant="tonal"
              :disabled="isSaving || serverId === (match.server?.id ?? null)"
              @click="onSaveServer"
            >
              {{ $t('form.save') }}
            </VBtn>
          </div>
        </section>

        <section v-if="canSetStreamMatch" class="match-dialog__section mt-4">
          <h3 class="text-subtitle-2 mb-2">
            {{ $t('pages.tournaments.match.stream') }}
          </h3>
          <div class="match-dialog__actions">
            <span
              v-if="isOnStream"
              class="text-medium-emphasis align-self-center"
              data-testid="match-dialog-on-stream"
            >
              {{ $t('pages.tournaments.match.isOnStream') }}
            </span>
            <VBtn
              :color="isOnStream ? undefined : 'primary'"
              :variant="isOnStream ? 'text' : 'tonal'"
              :disabled="isSaving"
              data-testid="match-dialog-stream"
              @click="onStreamMatch"
            >
              {{
                $t(
                  isOnStream
                    ? 'pages.tournaments.match.takeOffStream'
                    : 'pages.tournaments.match.showOnStream',
                )
              }}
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
  emptyResultEntry,
  evaluateResult,
  isRankKind,
  type ResultEntry,
} from '~/components/pages/gaming/tournaments/matchResult'
import {
  matchLabel,
  matchStatusColors,
  seatLink,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import useGameServers from '~/composables/pages/gaming/useGameServers'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { ListGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import type { SetResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { getResultKind } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMatchStatus,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// What a player or an admin does with a match: report, confirm or dispute a result, enter it, pick the server. The
// page hands down the match of its details, so the dialog follows the live updates.
interface Props {
  modelValue: boolean
  details: TournamentDetails
  match: TournamentDetailsMatch | null
}

const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'changed'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $tournaments = useTournaments()

const tournamentId = computed(() => props.details.tournament.id)
const matchTeams = computed(() =>
  [...(props.match?.teams ?? [])]
    .sort((a, b) => a.slot - b.slot)
    .map((team) => ({
      ...team,
      seat:
        props.details.teams.find(({ id }) => id === team.teamId)?.captainSeat ??
        null,
    })),
)
// A team the list doesn't know has no name to show, which the text for an unknown team stands in for
const teamName = (teamId: number) =>
  props.details.teams.find((team) => team.id === teamId)?.name ??
  $i18n.t('pages.tournaments.match.unknownTeam')
const isGuestTeam = (teamId: number) =>
  props.details.teams
    .find((team) => team.id === teamId)
    ?.members.every((member) => member.isGuest) ?? false

// The dialog is named after the match, e.g. the semi-final, which tells it apart from the other matches of the round
const title = computed(() => {
  if (!props.match) {
    return $i18n.t('pages.tournaments.match.header')
  }
  const { key, params } = matchLabel(props.match, props.details.matches)
  return $i18n.t(key, params ?? {})
})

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
  return teamName(match.reportedByTeamId)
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

// An admin who plays answers the report of the other team like every player. The form to enter a result of their own
// waits behind "Correct result", so that it does not compete with Confirm and Dispute.
const isAnswerFirst = computed(
  () => canSetResult.value && (canConfirm.value || canDispute.value),
)
const isCorrecting = ref(false)
// A report that a live update brings in while the admin types does not hide what was typed, nor the button that saves it
const isFormShown = computed(
  () =>
    hasForm.value &&
    (!isAnswerFirst.value || isCorrecting.value || isResultTouched.value),
)

// A bye is not played, so it has no server
const canSetServer = computed(
  () => !props.match?.isBye && $tournaments.isAllowedToSetServer.value,
)

// A bye is not played, so it is never on stream
const canSetStreamMatch = computed(
  () => !props.match?.isBye && $tournaments.isAllowedToSetStreamMatch.value,
)
const isOnStream = computed(
  () => props.match !== null && props.details.streamMatchId === props.match.id,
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
const hasRanks = computed(() => isRankKind(resultKind.value))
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
  if (isFormShown.value) {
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
// The form. It is filled when the dialog opens. While it is open a live update fills in what nobody touched, so that the
// form does not show, or send, what the match has long left behind, and leaves alone what somebody typed or picked: the
// result (all its fields) and the server are touched separately.
const entries = ref<Record<number, ResultEntry>>({})
const serverId = ref<number | null>(null)
const isResultTouched = ref(false)
const isServerTouched = ref(false)
const hasSubmitted = ref(false)

const entryOf = (teamId: number): ResultEntry =>
  entries.value[teamId] ?? emptyResultEntry
const setScore = (teamId: number, score: string) => {
  entries.value[teamId] = { ...entryOf(teamId), score }
  isResultTouched.value = true
}
const setRank = (teamId: number, rank: number | null) => {
  entries.value[teamId] = { ...entryOf(teamId), rank }
  isResultTouched.value = true
}
const setServer = (id: number | null) => {
  serverId.value = id
  isServerTouched.value = true
}

// What the match showed when the form was filled. An admin's result is sent with it, so the backend refuses a result
// typed over a report that arrived later, which the live update left out of the touched form.
const resultLoaded = ref<SetResultBodySchema['loaded'] | null>(null)
const shownResult = (match: TournamentDetailsMatch) =>
  match.teams.map(({ teamId, score, rank }) => ({ teamId, score, rank }))

const fillResult = () => {
  entries.value = Object.fromEntries(
    (props.match?.teams ?? []).map(({ teamId, score, rank }) => [
      teamId,
      { score: score === null ? '' : String(score), rank },
    ]),
  )
  resultLoaded.value = props.match
    ? { status: props.match.status, teams: shownResult(props.match) }
    : null
  isResultTouched.value = false
}
const fillServer = () => {
  serverId.value = props.match?.server?.id ?? null
  isServerTouched.value = false
}
const fill = () => {
  fillResult()
  fillServer()
  hasSubmitted.value = false
  isCorrecting.value = false
}

const evaluation = computed(() =>
  props.match
    ? evaluateResult(
        resultKind.value,
        props.details.tournament.mode,
        props.match.stage,
        matchTeams.value.map(({ teamId }) => teamId),
        entries.value,
      )
    : null,
)

// The game servers are loaded once an admin opens the dialog, not with every tournament page
const $gameServers = useGameServers()
const servers = ref<ListGameServerPayloadSchema>([])
const isLoadingServers = ref(false)
const loadServers = async () => {
  if (isLoadingServers.value) {
    return
  }
  isLoadingServers.value = true
  // a failed load keeps the list that is shown
  const list = await $gameServers.apiList()
  if (list) {
    servers.value = list
  }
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
  (match, previous) => {
    if (!isDialogOpen.value) {
      // the dialog fills itself when it opens
      return
    }
    if (!match) {
      // e.g. a reset took the matches away
      isDialogOpen.value = false
    } else if (match.id !== previous?.id) {
      // what was typed is not meant for another match
      fill()
    } else {
      if (!isResultTouched.value) {
        fillResult()
      }
      if (!isServerTouched.value) {
        fillServer()
      }
    }
  },
)

// Every request tells the page and closes the dialog once the backend took it, a failure leaves the dialog as it is. A
// match that changed meanwhile closes it as well, the page then shows what the match has now. The server is the
// exception: it is picked before the result is in, so the dialog stays open and keeps what was typed.
const isSaving = ref(false)
const run = async (
  request: () => Promise<unknown>,
  onDone: () => void = () => {
    isDialogOpen.value = false
  },
) => {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  try {
    const outcome = await request()
    if (outcome && outcome !== 'failed') {
      $emit('changed')
      onDone()
    }
  } finally {
    isSaving.value = false
  }
}

const onSubmit = async () => {
  const { match } = props
  if (!match || !isFormShown.value) {
    return
  }
  hasSubmitted.value = true
  const result = evaluation.value
  const loaded = resultLoaded.value
  if (!result || 'problem' in result || !loaded) {
    return
  }
  await run(() =>
    canSetResult.value
      ? $tournaments.apiSetResult(
          tournamentId.value,
          match.id,
          result.teams,
          loaded,
        )
      : $tournaments.apiReport(tournamentId.value, match.id, result.teams),
  )
}

// The answer goes with the result the dialog shows, so it never confirms a result reported again meanwhile
const onConfirm = async () => {
  const { match } = props
  if (match) {
    await run(() =>
      $tournaments.apiConfirm(tournamentId.value, match.id, {
        teams: shownResult(match),
      }),
    )
  }
}

const {
  isConfirmDialogOpen: isDisputeDialogOpen,
  confirmDialogData: disputeDialogData,
  onDelete: askDispute,
} = useConfirmationDialog<TournamentDetailsMatch>()
const onDispute = async (match: TournamentDetailsMatch) => {
  await run(() =>
    $tournaments.apiDispute(tournamentId.value, match.id, {
      teams: shownResult(match),
    }),
  )
}

const onSaveServer = async () => {
  const { match } = props
  if (match) {
    // the saved server is no longer a pick of its own, so the live update with it fills the field again
    await run(
      () =>
        $tournaments.apiSetServer(tournamentId.value, match.id, serverId.value),
      () => {
        isServerTouched.value = false
      },
    )
  }
}

// Like the server it leaves the dialog open and the typed result alone, the live update shows the mark
const onStreamMatch = async () => {
  const { match } = props
  if (match) {
    await run(
      () =>
        $tournaments.apiSetStreamMatch(
          tournamentId.value,
          isOnStream.value ? null : match.id,
        ),
      () => {
        // the dialog stays open, the button shows the new state
      },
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

.match-dialog__entry + .match-dialog__entry {
  margin-top: 12px;
}

.match-dialog__entry-name {
  margin-bottom: 4px;
  overflow-wrap: anywhere;
}

// A team's fields next to each other as long as they fit
.match-dialog__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}

.match-dialog__report {
  margin-bottom: 16px;
}

.match-dialog__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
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
