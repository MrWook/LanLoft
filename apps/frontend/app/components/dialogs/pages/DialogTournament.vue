<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.tournaments.dialog.header')"
    :edit-title="$t('pages.tournaments.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VAlert
        v-if="isLocked"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-4"
        data-testid="tournament-dialog-locked"
      >
        {{ $t('pages.tournaments.dialog.settingsLocked') }}
      </VAlert>
      <VRow>
        <VCol v-if="isTemplatePickerShown" cols="12">
          <!-- fills the form below, which stays editable -->
          <VSelect
            v-model="templateId"
            name="template"
            :items="templates"
            item-title="name"
            item-value="id"
            :label="$t('pages.tournaments.dialog.template')"
            :hint="$t('pages.tournaments.dialog.templateHint')"
            :loading="isLoadingTemplates"
            persistent-hint
            clearable
            @update:model-value="fillFromTemplate"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.tournaments.dialog.name')"
            :counter="TOURNAMENT_NAME_MAX_LENGTH"
            :maxlength="TOURNAMENT_NAME_MAX_LENGTH"
            :rules="[ruleRequireText]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <!-- the games of the list, the box art of the tournament follows the game -->
          <VAutocomplete
            v-model="model.gameName"
            name="gameName"
            :items="games"
            item-title="name"
            item-value="name"
            :label="$t('pages.tournaments.dialog.game')"
            :hint="
              isGameRequired
                ? $t('pages.tournaments.dialog.templateGameMissing')
                : undefined
            "
            :persistent-hint="isGameRequired"
            :rules="isGameRequired ? [ruleRequireGame] : []"
            :loading="isLoadingGames"
            clearable
          />
        </VCol>
        <VCol cols="12" sm="6">
          <!-- the native picker, a tournament can start on any day, not only on one of the LAN party; it knows no zone,
          its value is read as a wall clock of the party's zone -->
          <VTextField
            v-model="model.startsAt"
            name="startsAt"
            type="datetime-local"
            :label="$t('pages.tournaments.dialog.startsAt')"
            :hint="$t('form.partyTimeZoneHint', { timeZone })"
            persistent-hint
            :rules="[ruleRequireText]"
          />
        </VCol>
        <VCol cols="12">
          <VSelect
            v-model="model.mode"
            name="mode"
            :items="modeOptions"
            :label="$t('pages.tournaments.dialog.mode')"
            :hint="$t(`pages.tournaments.modeDescriptions.${model.mode}`)"
            :disabled="isLocked"
            persistent-hint
            @update:model-value="resetSettings"
          />
        </VCol>
        <VCol cols="12" sm="4">
          <VTextField
            v-model="model.teamSize"
            name="teamSize"
            type="number"
            :label="$t('pages.tournaments.dialog.teamSize')"
            :rules="[ruleTeamSize]"
            :disabled="isLocked"
          />
        </VCol>
        <VCol cols="12" sm="4">
          <VTextField
            :ref="(field) => setField('minTeamSize', field)"
            v-model="model.minTeamSize"
            name="minTeamSize"
            type="number"
            :label="$t('pages.tournaments.dialog.minTeamSize')"
            :rules="[ruleMinTeamSize]"
            :disabled="isLocked"
          />
        </VCol>
        <VCol cols="12" sm="4">
          <VTextField
            v-model="model.maxTeams"
            name="maxTeams"
            type="number"
            :label="$t('pages.tournaments.dialog.maxTeams')"
            :hint="$t('pages.tournaments.dialog.maxTeamsHint')"
            :rules="[ruleMaxTeams]"
            persistent-hint
          />
        </VCol>
      </VRow>

      <fieldset class="tournament-dialog__settings">
        <legend class="text-subtitle-1 mb-2">
          {{ $t('pages.tournaments.dialog.settings') }}
        </legend>
        <VRow>
          <VCol
            v-for="setting in shownNumberSettings"
            :key="setting"
            cols="12"
            sm="6"
          >
            <VTextField
              :ref="(field) => setField(setting, field)"
              v-model="model[setting]"
              :name="setting"
              type="number"
              :label="$t(`pages.tournaments.dialog.${setting}`)"
              :placeholder="placeholders[setting]"
              :hint="getHint(setting)"
              :persistent-hint="Boolean(getHint(setting))"
              :rules="getRules(setting)"
              :disabled="isLocked"
              persistent-placeholder
            />
          </VCol>
          <VCol v-if="isShown('topCut')" cols="12" sm="6">
            <VSelect
              v-model="model.topCut"
              name="topCut"
              :items="topCutOptions"
              :label="$t('pages.tournaments.dialog.topCut')"
              :hint="$t('pages.tournaments.dialog.topCutHint')"
              :disabled="isLocked"
              persistent-hint
            />
          </VCol>
          <VCol v-if="isShown('pointsPerRank')" cols="12">
            <VTextField
              v-model="model.pointsPerRank"
              name="pointsPerRank"
              :label="$t('pages.tournaments.dialog.pointsPerRank')"
              :placeholder="placeholders.pointsPerRank"
              :hint="$t('pages.tournaments.dialog.pointsPerRankHint')"
              :rules="[rulePointsPerRank]"
              :disabled="isLocked"
              persistent-hint
              persistent-placeholder
            />
          </VCol>
          <VCol v-if="isShown('thirdPlaceMatch')" cols="12">
            <VSwitch
              v-model="model.thirdPlaceMatch"
              name="thirdPlaceMatch"
              color="primary"
              :label="$t('pages.tournaments.dialog.thirdPlaceMatch')"
              :disabled="isLocked"
              hide-details="auto"
            />
          </VCol>
        </VRow>
      </fieldset>

      <VRow class="mt-0">
        <VCol cols="12">
          <VTextarea
            v-model="model.description"
            name="description"
            :label="$t('pages.tournaments.dialog.description')"
            :counter="TOURNAMENT_DESCRIPTION_MAX_LENGTH"
            :maxlength="TOURNAMENT_DESCRIPTION_MAX_LENGTH"
            rows="2"
            max-rows="6"
            auto-grow
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.rules"
            name="rules"
            :label="$t('pages.tournaments.dialog.rules')"
            :hint="$t('pages.tournaments.dialog.markdownHint')"
            :counter="TOURNAMENT_RULES_MAX_LENGTH"
            :maxlength="TOURNAMENT_RULES_MAX_LENGTH"
            rows="3"
            max-rows="6"
            auto-grow
            persistent-hint
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { addHours } from 'date-fns'
import { getStartFromOffset } from '~/components/pages/gaming/tournaments/tournamentTemplate'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useGames from '~/composables/admin/useGames'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useSettings from '~/composables/useSettings'
import useTimeZone from '~/composables/useTimeZone'
import { fromDateTimeField, toDateTimeField } from '~/utils/wallClock'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import type { CreateTournamentBodySchema } from '@repo/shared/src/api/gaming/tournaments/createTournament.schema'
import type { EditTournamentBodySchema } from '@repo/shared/src/api/gaming/tournaments/editTournament.schema'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  resolveTournamentSettings,
  SWISS_TOP_CUTS,
  validateTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TOURNAMENT_DESCRIPTION_MAX_LENGTH,
  TOURNAMENT_MAX_TEAMS,
  TOURNAMENT_MAX_TEAM_SIZE,
  TOURNAMENT_MIN_TEAMS,
  TOURNAMENT_NAME_MAX_LENGTH,
  TOURNAMENT_RULES_MAX_LENGTH,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

interface Props {
  modelValue: boolean
  data?: TournamentDetails['tournament']
}

type NumberSetting =
  | 'matchSize'
  | 'advancePerMatch'
  | 'bestOf'
  | 'groupCount'
  | 'advancePerGroup'
  | 'pointsWin'
  | 'pointsDraw'
  | 'pointsLoss'
  | 'rounds'
type Setting = NumberSetting | 'thirdPlaceMatch' | 'pointsPerRank' | 'topCut'

// The fields are texts, so an empty one is "not set": the setting is left out and the backend resolves its default
type TournamentForm = Record<NumberSetting | 'pointsPerRank', string> & {
  name: string
  gameName: string | null
  mode: TournamentMode
  // the wall clock of the datetime-local field in the party's zone, e.g. "2019-11-22T15:00"
  startsAt: string
  teamSize: string
  minTeamSize: string
  // empty for as many teams as sign up
  maxTeams: string
  description: string
  rules: string
  thirdPlaceMatch: boolean
  // 0 for no top cut
  topCut: number
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()

const isEdit = computed(() => {
  return Boolean(props.data)
})
// The matches of a started tournament are built on its mode, settings and team sizes
const isLocked = computed(() => {
  const status = props.data?.status
  return status === TournamentStatus.RUNNING || status === TournamentStatus.DONE
})

const modeOptions = computed(() => {
  return Object.values(TournamentMode).map((mode) => ({
    title: $i18n.t(`pages.tournaments.modes.${mode}`),
    value: mode,
  }))
})

// The settings each mode has. Double elimination, round robin and groups + playoffs play 1v1 matches only, which
// leaves them without a match size. A third place match is for single elimination and the playoffs of the groups,
// placement elimination refuses it.
const settingsOfMode: Record<TournamentMode, Setting[]> = {
  [TournamentMode.SINGLE_ELIMINATION]: [
    'matchSize',
    'advancePerMatch',
    'bestOf',
    'thirdPlaceMatch',
  ],
  [TournamentMode.PLACEMENT_ELIMINATION]: [
    'matchSize',
    'advancePerMatch',
    'bestOf',
  ],
  [TournamentMode.DOUBLE_ELIMINATION]: ['bestOf'],
  [TournamentMode.GROUPS_PLAYOFFS]: [
    'groupCount',
    'advancePerGroup',
    'pointsWin',
    'pointsDraw',
    'pointsLoss',
    'bestOf',
    'thirdPlaceMatch',
  ],
  [TournamentMode.FFA_RANK_POINTS]: ['rounds', 'matchSize', 'pointsPerRank'],
  [TournamentMode.FFA_SCORE]: ['rounds', 'matchSize'],
  [TournamentMode.ROUND_ROBIN]: [
    'pointsWin',
    'pointsDraw',
    'pointsLoss',
    'bestOf',
  ],
  [TournamentMode.SWISS]: ['rounds', 'bestOf', 'topCut'],
}
const topCutOptions = computed(() =>
  SWISS_TOP_CUTS.map((value) => ({
    title:
      value === 0
        ? $i18n.t('pages.tournaments.dialog.topCutNone')
        : String(value),
    value,
  })),
)
const isFfa = (mode: TournamentMode) =>
  mode === TournamentMode.FFA_RANK_POINTS || mode === TournamentMode.FFA_SCORE

const isNumberSetting = (setting: Setting): setting is NumberSetting =>
  setting !== 'thirdPlaceMatch' &&
  setting !== 'pointsPerRank' &&
  setting !== 'topCut'

const shownNumberSettings = computed(() => {
  return settingsOfMode[model.value.mode].filter(isNumberSetting)
})

const { timeZone } = useTimeZone()
const toLocalDateTime = (date: Date) => toDateTimeField(date, timeZone.value)
// The instant of the field's wall clock, an invalid date for an empty or unreadable one
const instantOf = (value: string) => fromDateTimeField(value, timeZone.value)

const emptySettings = {
  matchSize: '',
  advancePerMatch: '',
  bestOf: '',
  groupCount: '',
  advancePerGroup: '',
  pointsWin: '',
  pointsDraw: '',
  pointsLoss: '',
  rounds: '',
  pointsPerRank: '',
  thirdPlaceMatch: false,
  topCut: 0,
}

const createEmptyForm = (): TournamentForm => ({
  name: '',
  gameName: null,
  mode: TournamentMode.SINGLE_ELIMINATION,
  startsAt: toLocalDateTime(addHours(new Date(), 1)),
  teamSize: '1',
  minTeamSize: '1',
  maxTeams: '',
  description: '',
  rules: '',
  ...emptySettings,
})

const model = ref<TournamentForm>(createEmptyForm())

// The template the form was filled from. Its game may be gone since, which the form then asks to replace.
const templateId = ref<number | null>(null)
const isGameRequired = ref(false)

// null for anything but a whole number
const parseInteger = (value: string): number | null => {
  return /^-?\d+$/.test(value.trim()) ? Number(value) : null
}

// A third place match is played by two teams, so it needs a resolved match size of 2, which an empty field is too.
// Groups + playoffs always play 1v1. The other modes don't list the toggle.
const isThirdPlaceMatchPossible = computed(() => {
  const matchSize = parseInteger(model.value.matchSize)
  return (
    resolveTournamentSettings(
      model.value.mode,
      matchSize === null ? {} : { matchSize },
    ).matchSize === 2
  )
})
// a match size that is no longer 2 takes the choice with it, so it is not back when the size is 2 again
watch(isThirdPlaceMatchPossible, (isPossible) => {
  if (!isPossible) {
    model.value.thirdPlaceMatch = false
  }
})

const isShown = (setting: Setting) =>
  settingsOfMode[model.value.mode].includes(setting) &&
  (setting !== 'thirdPlaceMatch' || isThirdPlaceMatchPossible.value)

const resetForm = () => {
  model.value = createEmptyForm()
  templateId.value = null
  isGameRequired.value = false
}

// The settings of the mode before come from another mode's idea of them, e.g. a match size of 2 would give a
// free-for-all heats of two
const resetSettings = () => {
  Object.assign(model.value, emptySettings)
}

// What a field shows while it is empty: what the backend makes of it
const placeholders = computed(() => {
  const resolved = resolveTournamentSettings(model.value.mode, {})
  return {
    matchSize: resolved.matchSize === null ? '' : String(resolved.matchSize),
    advancePerMatch: String(resolved.advancePerMatch),
    bestOf: String(resolved.bestOf),
    groupCount: String(resolved.groupCount),
    advancePerGroup: String(resolved.advancePerGroup),
    pointsWin: String(resolved.pointsWin),
    pointsDraw: String(resolved.pointsDraw),
    pointsLoss: String(resolved.pointsLoss),
    // the rounds of a Swiss tournament follow its teams, which the form doesn't know
    rounds: resolved.rounds === 0 ? '' : String(resolved.rounds),
    pointsPerRank: resolved.pointsPerRank.join(', '),
  }
})

const getHint = (setting: NumberSetting) => {
  // everyone plays in one match when it stays empty, which is not what an empty field of a bracket means
  if (setting === 'matchSize' && isFfa(model.value.mode)) {
    return $i18n.t('pages.tournaments.dialog.matchSizeHint')
  }
  if (setting === 'rounds' && model.value.mode === TournamentMode.SWISS) {
    return $i18n.t('pages.tournaments.dialog.roundsSwissHint')
  }
  return undefined
}

// The games are loaded once the dialog opens, not with every tournament page an admin visits
const $games = useGames()
const games = ref<ListGamesPayloadSchema>([])
const isLoadingGames = ref(false)
watch(
  isDialogOpen,
  async (isOpen) => {
    if (!isOpen || games.value.length || isLoadingGames.value) {
      return
    }
    isLoadingGames.value = true
    games.value = (await $games.apiList()) ?? []
    isLoadingGames.value = false
  },
  { immediate: true },
)

// The templates are loaded every time the dialog opens, one saved meanwhile is there
const $tournaments = useTournaments()
const { settings: partySettings } = useSettings()
const templates = ref<TournamentTemplate[]>([])
const isLoadingTemplates = ref(false)
const isTemplatePickerShown = computed(
  () =>
    !isEdit.value &&
    $tournaments.isAllowedToListTemplates.value &&
    templates.value.length > 0,
)
watch(
  isDialogOpen,
  async (isOpen) => {
    if (
      !isOpen ||
      isEdit.value ||
      !$tournaments.isAllowedToListTemplates.value ||
      isLoadingTemplates.value
    ) {
      return
    }
    isLoadingTemplates.value = true
    templates.value = (await $tournaments.apiTemplateList()) ?? []
    isLoadingTemplates.value = false
  },
  { immediate: true },
)

const fillFromTemplate = (id: number | null) => {
  const template = templates.value.find((entry) => entry.id === id)
  if (!template) {
    return
  }
  const { settings } = template
  // an empty field is the default of the mode, as in a form that nobody filled
  const text = (value: number | null | undefined) =>
    value === null || value === undefined ? '' : String(value)
  const start = getStartFromOffset(
    template.startOffsetMinutes,
    partySettings.value.config.lanPartyStart,
  )
  model.value = {
    name: template.name,
    gameName: template.gameName,
    mode: template.mode,
    // without an offset or a party start there is nothing to prefill, the field asks for one
    startsAt: start ? toLocalDateTime(start) : '',
    teamSize: String(template.teamSize),
    minTeamSize: String(template.minTeamSize),
    maxTeams: text(template.maxTeams),
    description: template.description,
    rules: template.rules,
    matchSize: text(settings.matchSize),
    advancePerMatch: text(settings.advancePerMatch),
    bestOf: text(settings.bestOf),
    groupCount: text(settings.groupCount),
    advancePerGroup: text(settings.advancePerGroup),
    pointsWin: text(settings.pointsWin),
    pointsDraw: text(settings.pointsDraw),
    pointsLoss: text(settings.pointsLoss),
    rounds: text(settings.rounds),
    pointsPerRank: settings.pointsPerRank?.join(', ') ?? '',
    thirdPlaceMatch: settings.thirdPlaceMatch ?? false,
    topCut: settings.topCut ?? 0,
  }
  // the game was removed from the list since, or the template never had one
  isGameRequired.value = template.gameName === null
}

// Validation: the limits of tournamentSettingsTypebox, so a value the backend refuses is refused here
const numberLimits: Record<NumberSetting, { min: number; max: number }> = {
  matchSize: { min: 2, max: 64 },
  // fewer teams advance than play in a match
  advancePerMatch: { min: 1, max: 63 },
  bestOf: { min: 1, max: 9 },
  groupCount: { min: 1, max: 16 },
  advancePerGroup: { min: 1, max: 16 },
  pointsWin: { min: 0, max: 100 },
  pointsDraw: { min: 0, max: 100 },
  pointsLoss: { min: 0, max: 100 },
  rounds: { min: 1, max: 20 },
}
const pointsPerRankLimits = { min: 0, max: 1000, minCount: 1, maxCount: 64 }
const teamSizeLimits = { min: 1, max: TOURNAMENT_MAX_TEAM_SIZE }
const maxTeamsLimits = { min: TOURNAMENT_MIN_TEAMS, max: TOURNAMENT_MAX_TEAMS }

const message = (key: string, params?: Record<string, unknown>) =>
  $i18n.t(`pages.tournaments.dialog.validation.${key}`, params ?? {})

const isInRange = (
  value: string,
  { min, max }: { min: number; max: number },
) => {
  const number = parseInteger(value)
  return number !== null && number >= min && number <= max
}

const ruleRequireText = (value: string) => {
  return value.trim() === '' ? $i18n.t('form.validation.required') : true
}
const ruleRequireGame = (value: string | null) => {
  return value === null ? $i18n.t('form.validation.gameRequired') : true
}
const ruleInteger =
  (limits: { min: number; max: number }, isRequired: boolean) =>
  (value: string) => {
    if (value.trim() === '') {
      return isRequired ? $i18n.t('form.validation.required') : true
    }
    return isInRange(value, limits) ? true : message('range', limits)
  }
const ruleTeamSize = ruleInteger(teamSizeLimits, true)
const ruleMaxTeams = ruleInteger(maxTeamsLimits, false)
const ruleMinTeamSize = (value: string) => {
  const result = ruleTeamSize(value)
  if (result !== true) {
    return result
  }
  // A team of the full size always plays, so the minimum can't ask for more. A team size that is out of range says so
  // itself, the minimum is not to blame for it.
  if (
    ruleTeamSize(model.value.teamSize) === true &&
    Number(value) > Number(model.value.teamSize)
  ) {
    return message('minTeamSize')
  }
  return true
}

// The numbers of the points per rank, null when the text is not a list of them
const parsePointsPerRank = (value: string): number[] | null => {
  const { min, max, minCount, maxCount } = pointsPerRankLimits
  const numbers: number[] = []
  for (const part of value.split(',')) {
    const number = parseInteger(part)
    if (number === null || number < min || number > max) {
      return null
    }
    numbers.push(number)
  }
  return numbers.length >= minCount && numbers.length <= maxCount
    ? numbers
    : null
}
const rulePointsPerRank = (value: string) => {
  if (value.trim() === '' || parsePointsPerRank(value)) {
    return true
  }
  return message('pointsPerRankInvalid')
}

// The settings of the chosen mode, null as long as a field of them holds something that is not a number
const buildSettings = (): TournamentSettings | null => {
  const { mode } = model.value
  const settings: TournamentSettings = {}

  for (const setting of shownNumberSettings.value) {
    const value = model.value[setting].trim()
    if (value !== '') {
      const number = parseInteger(value)
      if (number === null) {
        return null
      }
      settings[setting] = number
    } else if (setting === 'matchSize' && isFfa(mode)) {
      // empty is everyone in one match, 0 would not be
      settings.matchSize = null
    }
  }

  if (isShown('pointsPerRank') && model.value.pointsPerRank.trim() !== '') {
    const pointsPerRank = parsePointsPerRank(model.value.pointsPerRank)
    if (!pointsPerRank) {
      return null
    }
    settings.pointsPerRank = pointsPerRank
  }
  if (isShown('thirdPlaceMatch') && model.value.thirdPlaceMatch) {
    settings.thirdPlaceMatch = true
  }
  if (isShown('topCut') && model.value.topCut > 0) {
    settings.topCut = model.value.topCut
  }
  return settings
}

// What the backend refuses of the settings together, it is the shared check itself
const areSettingsValid = () => {
  const settings = buildSettings()
  // a field with a text that is no number says so itself
  return !settings || validateTournamentSettings(model.value.mode, settings)
}
const isInRangeOrEmpty = (setting: NumberSetting) => {
  return (
    ruleInteger(numberLimits[setting], false)(model.value[setting]) === true
  )
}
// The two rules flag a field only when it is the one at fault: a match size or a group count that is out of range says
// so itself, and an empty one is the default, which is fine.
const ruleAdvancePerMatch = () => {
  if (!isInRangeOrEmpty('matchSize')) {
    return true
  }
  return areSettingsValid() ? true : message('advanceInvalid')
}
const ruleAdvancePerGroup = () => {
  if (!isInRangeOrEmpty('groupCount')) {
    return true
  }
  return areSettingsValid() ? true : message('groupsInvalid')
}

// A field is validated when its own text changes, so the message of one that depends on another stays after the other
// is corrected: these are validated again when the field they depend on changes
interface ValidatableField {
  validate: () => Promise<string[]>
}
const fields: Record<string, ValidatableField | null> = {}
const setField = (name: string, field: unknown) => {
  fields[name] = field as ValidatableField | null
}
const revalidate = (name: string) => {
  void fields[name]?.validate()
}
// after the render, so the fields exist whose text a change of the form (e.g. filling it) just put in place
const revalidateWhenChanged = (source: () => string, name: string) => {
  watch(
    source,
    () => {
      revalidate(name)
    },
    { flush: 'post' },
  )
}
revalidateWhenChanged(() => model.value.matchSize, 'advancePerMatch')
revalidateWhenChanged(() => model.value.groupCount, 'advancePerGroup')
revalidateWhenChanged(() => model.value.teamSize, 'minTeamSize')

const getRules = (setting: NumberSetting) => {
  const rules = [ruleInteger(numberLimits[setting], false)]
  if (setting === 'advancePerMatch') {
    rules.push(ruleAdvancePerMatch)
  }
  if (setting === 'advancePerGroup') {
    rules.push(ruleAdvancePerGroup)
  }
  return rules
}

// null when a setting holds something that is no number. The rules refuse that before, this keeps a bypassed validation
// from sending the other settings without it.
const toBody = (): CreateTournamentBodySchema | null => {
  const settings = buildSettings()
  if (!settings) {
    return null
  }
  return {
    name: model.value.name.trim(),
    gameName: model.value.gameName ?? null,
    mode: model.value.mode,
    startsAt: instantOf(model.value.startsAt).toISOString(),
    teamSize: Number(model.value.teamSize),
    minTeamSize: Number(model.value.minTeamSize),
    maxTeams:
      model.value.maxTeams.trim() === '' ? null : Number(model.value.maxTeams),
    description: model.value.description.trim(),
    rules: model.value.rules.trim(),
    settings,
  }
}

const dialogClose = () => {
  isDialogOpen.value = false
}

// add
const onSave = async () => {
  const body = toBody()
  if (!body) {
    return
  }
  const response = await $tournaments.apiCreate(body)
  if (response) {
    $emit('save', { id: response.id })
    resetForm()
    dialogClose()
  }
}

// Edit
// The tournament the form was filled with, which the edit sends along: the server refuses it once another edit changed
// the tournament meanwhile
const loaded = ref<EditTournamentBodySchema['loaded'] | null>(null)

const fillForm = (tournament: TournamentDetails['tournament']) => {
  const { settings } = tournament
  loaded.value = {
    name: tournament.name,
    gameName: tournament.gameName,
    mode: tournament.mode,
    startsAt: tournament.startsAt,
    teamSize: tournament.teamSize,
    minTeamSize: tournament.minTeamSize,
    maxTeams: tournament.maxTeams,
    description: tournament.description,
    rules: tournament.rules,
    settings,
  }
  model.value = {
    name: tournament.name,
    gameName: tournament.gameName,
    mode: tournament.mode,
    startsAt: toLocalDateTime(new Date(tournament.startsAt)),
    teamSize: String(tournament.teamSize),
    minTeamSize: String(tournament.minTeamSize),
    maxTeams: tournament.maxTeams === null ? '' : String(tournament.maxTeams),
    description: tournament.description,
    rules: tournament.rules,
    matchSize: settings.matchSize === null ? '' : String(settings.matchSize),
    advancePerMatch: String(settings.advancePerMatch),
    bestOf: String(settings.bestOf),
    groupCount: String(settings.groupCount),
    advancePerGroup: String(settings.advancePerGroup),
    pointsWin: String(settings.pointsWin),
    pointsDraw: String(settings.pointsDraw),
    pointsLoss: String(settings.pointsLoss),
    // the details leave out the rounds of a Swiss tournament that follow its teams, which is what an empty field says
    rounds: settings.rounds === undefined ? '' : String(settings.rounds),
    pointsPerRank: settings.pointsPerRank.join(', '),
    thirdPlaceMatch: settings.thirdPlaceMatch,
    topCut: settings.topCut,
  }
}

const fillFormOrReset = () => {
  if (props.data) {
    fillForm(props.data)
  } else {
    resetForm()
  }
}
fillFormOrReset()
watch(
  () => props.data,
  () => {
    // the tournament of a page that keeps up to date is a new object with every refresh, which must not take the
    // text from under the fingers of whoever edits it: the dialog fills the form again when it opens
    if (!isDialogOpen.value) {
      fillFormOrReset()
    }
  },
)

watch(isDialogOpen, (isOpen) => {
  if (!isOpen) {
    return
  }
  if (props.data) {
    // whatever was left in the form when the dialog closed is not what the tournament has
    fillForm(props.data)
  } else if (
    templateId.value === null &&
    instantOf(model.value.startsAt) <= new Date()
  ) {
    // the default start is set when the form is reset, an hour later it may have passed while the page stayed open
    model.value.startsAt = createEmptyForm().startsAt
  }
})

const onEdit = async () => {
  const { data } = props
  const body = toBody()
  if (!data || !body || !loaded.value) {
    return
  }
  const result = await $tournaments.apiUpdate(data.id, {
    ...body,
    loaded: loaded.value,
  })
  // a refused stale edit closes the dialog as well, the page then shows what the other edit saved
  if (result !== 'failed') {
    $emit('edit', { id: data.id })
    dialogClose()
  }
}
</script>

<style lang="scss" scoped>
.tournament-dialog__settings {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
</style>
