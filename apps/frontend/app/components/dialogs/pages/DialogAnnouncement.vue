<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.announcements.dialog.header')"
    :edit-title="$t('pages.announcements.dialog.editHeader')"
    :is-edit="isEdit"
    :primary-text="primaryText"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol v-if="isTargetsGone" cols="12">
          <VAlert
            type="warning"
            variant="tonal"
            density="compact"
            data-testid="announcement-targets-gone"
          >
            {{ $t('pages.announcements.dialog.targetsGone') }}
          </VAlert>
        </VCol>
        <VCol cols="12">
          <!-- a browser counts UTF-16 units, so an emoji takes two, the server has the last word -->
          <VTextarea
            v-model="message"
            name="message"
            :label="$t('pages.announcements.dialog.message')"
            :counter="ANNOUNCEMENT_MAX_LENGTH"
            :maxlength="ANNOUNCEMENT_MAX_LENGTH"
            :rules="[ruleRequire]"
            auto-grow
            rows="2"
          />
        </VCol>
        <!-- picking needs the users, without the permission to list them an announcement goes to everyone -->
        <VCol v-if="$users.isAllowedToList.value" cols="12">
          <VAutocomplete
            v-model="userIds"
            name="userIds"
            :items="recipientOptions"
            :label="$t('pages.announcements.dialog.recipients')"
            :loading="isLoadingUsers"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="tournamentIds"
            name="tournamentIds"
            :items="toOptions(targetOptions.tournaments)"
            :label="$t('pages.announcements.dialog.tournaments')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="permissionGroupIds"
            name="permissionGroupIds"
            :items="toOptions(targetOptions.permissionGroups)"
            :label="$t('pages.announcements.dialog.permissionGroups')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="seatingPlanIds"
            name="seatingPlanIds"
            :items="toOptions(targetOptions.seatingPlans)"
            :label="$t('pages.announcements.dialog.seatingPlans')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="seatingTableIds"
            name="seatingTableIds"
            :items="
              toOptionsWithPending(
                targetOptions.seatingTables,
                AnnouncementTargetKind.SEATING_TABLE,
              )
            "
            :label="$t('pages.announcements.dialog.seatingTables')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="seatingAreaIds"
            name="seatingAreaIds"
            :items="
              toOptionsWithPending(
                targetOptions.seatingAreas,
                AnnouncementTargetKind.SEATING_AREA,
              )
            "
            :label="$t('pages.announcements.dialog.seatingAreas')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12" md="4">
          <VAutocomplete
            v-model="gameIds"
            name="gameIds"
            :items="
              toOptionsWithPending(
                targetOptions.games,
                AnnouncementTargetKind.GAME,
              )
            "
            :label="$t('pages.announcements.dialog.games')"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <!-- below every picker, not only the users', since the users' picker is missing without the permission to list them -->
        <VCol cols="12" class="pt-0">
          <div
            class="text-caption text-medium-emphasis"
            data-testid="announcement-recipients-hint"
          >
            {{ $t('pages.announcements.dialog.recipientsHint') }}
          </div>
        </VCol>
        <VCol cols="12" md="6">
          <!-- the big screen shows one announcement to everyone, so a targeted one cannot take it over -->
          <VSwitch
            v-model="isTakeover"
            name="takeover"
            :label="$t('pages.announcements.dialog.takeover')"
            :disabled="hasTargets"
            :hint="
              $t(
                hasTargets
                  ? 'pages.announcements.dialog.takeoverTargeted'
                  : 'pages.announcements.dialog.takeoverHint',
              )
            "
            persistent-hint
            color="primary"
            data-testid="announcement-takeover"
          />
        </VCol>
        <VCol cols="12" md="6">
          <VSelect
            v-model="takeoverSeconds"
            name="takeoverSeconds"
            :items="takeoverOptions"
            :label="$t('pages.announcements.dialog.takeoverDuration')"
            :disabled="!isTakeover || hasTargets"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            ref="sendAtField"
            v-model="sendAt"
            name="sendAt"
            type="datetime-local"
            :label="$t('pages.announcements.dialog.sendAt')"
            :hint="
              $t(
                isEdit
                  ? 'pages.announcements.dialog.sendAtEditHint'
                  : 'pages.announcements.dialog.sendAtHint',
                { timeZone },
              )
            "
            :rules="
              isEdit
                ? [ruleCompleteDateTime, ruleSendAtRequired]
                : [ruleCompleteDateTime]
            "
            persistent-hint
            :clearable="!isEdit"
          />
        </VCol>
        <!-- an announcement sent at once has nothing to repeat, the server ignores a repeat there -->
        <template v-if="isRepeatShown">
          <VCol cols="12" :md="repeatMode === RepeatMode.HOURS ? 4 : 6">
            <VSelect
              v-model="repeatMode"
              name="repeatMode"
              :items="repeatModeOptions"
              :label="$t('pages.announcements.dialog.repeat')"
              :hint="$t('pages.announcements.dialog.repeatHint')"
              persistent-hint
              data-testid="announcement-repeat"
            />
          </VCol>
          <VCol v-if="repeatMode === RepeatMode.HOURS" cols="12" md="3">
            <VTextField
              v-model="repeatHours"
              name="repeatHours"
              type="number"
              min="1"
              max="23"
              :label="$t('pages.announcements.dialog.repeatHours')"
              :rules="[ruleRepeatHours]"
            />
          </VCol>
          <VCol
            v-if="repeatMode !== RepeatMode.NEVER"
            cols="12"
            :md="repeatMode === RepeatMode.HOURS ? 5 : 6"
          >
            <VTextField
              v-model="repeatUntil"
              name="repeatUntil"
              type="datetime-local"
              :label="$t('pages.announcements.dialog.repeatUntil')"
              :hint="repeatUntilHint"
              persistent-hint
            />
          </VCol>
        </template>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useUsers from '~/composables/pages/admin/useUsers'
import {
  ANNOUNCEMENT_MAX_LENGTH,
  REPEAT_MAX_HOURS,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import type { ListUserPayloadSchema } from '@repo/shared/src/api/admin/users/listUser.schema'
import {
  type AnnouncementTarget,
  AnnouncementTargetKind,
} from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import type {
  AnnouncementTargetOptionsPayloadSchema,
  ScheduledAnnouncementEntry,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import useTimeZone from '~/composables/useTimeZone'
import { TZDate } from '@date-fns/tz'
import { addDays, format, isValid, parseISO } from 'date-fns'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import useSettings from '~/composables/useSettings'

const $i18n = useI18n()
const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  // the message of a sent announcement to start from
  template?: string | null
  // a pending announcement to edit
  data?: ScheduledAnnouncementEntry | null
}

const props = withDefaults(defineProps<Props>(), {
  template: null,
  data: null,
})
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const message = ref('')
// Only the message is copied: a sent announcement keeps the users its targets resolved to, not the targets
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen && props.template !== null) {
      message.value = props.template
    }
  },
  { immediate: true },
)
// none of the pickers filled means everyone
const userIds = ref<number[]>([])
const tournamentIds = ref<number[]>([])
const permissionGroupIds = ref<number[]>([])
const seatingPlanIds = ref<number[]>([])
const seatingTableIds = ref<number[]>([])
const seatingAreaIds = ref<number[]>([])
const gameIds = ref<number[]>([])
// the local time of the field, e.g. "2026-12-01T20:30", empty means now
const sendAt = ref('')
// off by default, as a takeover pushes everything else off the big screen
const isTakeover = ref(false)
const takeoverSeconds = ref(60)
// daily is a repeat of 24 hours on the wall clock of the party, the hours are the ones between two sends
enum RepeatMode {
  NEVER = 'never',
  DAILY = 'daily',
  HOURS = 'hours',
}
const DAILY_HOURS = REPEAT_MAX_HOURS
const DEFAULT_REPEAT_HOURS = 3
const repeatMode = ref(RepeatMode.NEVER)
const repeatHours = ref(String(DEFAULT_REPEAT_HOURS))
// the local time of the field like `sendAt`, empty means the end of the party (the server follows its dates)
const repeatUntil = ref('')
const sendAtField = ref<{ $el: HTMLElement } | null>(null)

const { timeZone, inTimeZone } = useTimeZone()
const { settings: partySettings } = useSettings()

const toLocalDateTime = (date: Date) => {
  // a party without an end has no date to start from, the server then asks for one
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return format(date, "yyyy-MM-dd'T'HH:mm", { in: inTimeZone.value })
}
// Like the server's `partyWindow`: 00:00 of the day after the `lanPartyEnd` day in the party's zone. The setting is a
// date, which the settings read as the UTC midnight of that day, so only its date part counts.
const partyEnd = computed(() => {
  const { lanPartyEnd } = partySettings.value.config
  if (Number.isNaN(lanPartyEnd.getTime())) {
    return ''
  }
  const endDay = parseISO(lanPartyEnd.toISOString().slice(0, 10), {
    in: inTimeZone.value,
  })
  if (!isValid(endDay)) {
    return ''
  }
  return toLocalDateTime(
    new Date(addDays(endDay, 1, { in: inTimeZone.value }).getTime()),
  )
})
const repeatUntilHint = computed(() => {
  if (!partyEnd.value) {
    return $i18n.t('pages.announcements.dialog.repeatUntilHintNoEnd')
  }
  return $i18n.t('pages.announcements.dialog.repeatUntilHint', {
    end: partyEnd.value.replace('T', ' '),
  })
})

const isEdit = computed(() => props.data !== null)
// targeted, but every target was deleted: saved without new ones, it would go to everyone instead of nobody
const isTargetsGone = computed(() => {
  return Boolean(props.data?.isTargeted && !props.data.targets.length)
})

const reset = () => {
  message.value = ''
  isTakeover.value = false
  takeoverSeconds.value = 60
  userIds.value = []
  tournamentIds.value = []
  permissionGroupIds.value = []
  seatingPlanIds.value = []
  seatingTableIds.value = []
  seatingAreaIds.value = []
  gameIds.value = []
  sendAt.value = ''
  repeatMode.value = RepeatMode.NEVER
  repeatHours.value = String(DEFAULT_REPEAT_HOURS)
  repeatUntil.value = ''
}
const idsOf = (kind: AnnouncementTargetKind) => {
  return (props.data?.targets ?? [])
    .filter((target) => target.kind === kind)
    .map(({ id }) => id)
}
// The form of an edit starts from the entry, an add after an edit starts empty again. The users fill `userIds` even
// without the permission to list them, so an edit keeps them.
let isFilledFromEntry = false
// The time the form was filled with, which the edit sends as `expectedSendAt`: kept apart from `props.data`, so an
// entry the page swaps in while the dialog stays open never vouches for a form that holds the old time.
let filledSendAt = ''
watch(
  isDialogOpen,
  (isOpen) => {
    if (!isOpen) {
      return
    }
    if (props.data) {
      message.value = props.data.message
      userIds.value = idsOf(AnnouncementTargetKind.USER)
      tournamentIds.value = idsOf(AnnouncementTargetKind.TOURNAMENT)
      permissionGroupIds.value = idsOf(AnnouncementTargetKind.PERMISSION_GROUP)
      seatingPlanIds.value = idsOf(AnnouncementTargetKind.SEATING_PLAN)
      seatingTableIds.value = idsOf(AnnouncementTargetKind.SEATING_TABLE)
      seatingAreaIds.value = idsOf(AnnouncementTargetKind.SEATING_AREA)
      gameIds.value = idsOf(AnnouncementTargetKind.GAME)
      isTakeover.value = props.data.takeoverSeconds !== null
      takeoverSeconds.value = props.data.takeoverSeconds ?? 60
      sendAt.value = toLocalDateTime(new Date(props.data.sendAt))
      filledSendAt = props.data.sendAt
      const { repeatEveryHours, repeatUntil: until } = props.data
      if (repeatEveryHours === null) {
        repeatMode.value = RepeatMode.NEVER
      } else if (repeatEveryHours === DAILY_HOURS) {
        repeatMode.value = RepeatMode.DAILY
      } else {
        repeatMode.value = RepeatMode.HOURS
        repeatHours.value = String(repeatEveryHours)
      }
      // a series without an end of its own stays empty, so it runs to the end of the party
      repeatUntil.value = until ? toLocalDateTime(new Date(until)) : ''
      isFilledFromEntry = true
    } else if (isFilledFromEntry) {
      reset()
      isFilledFromEntry = false
    }
  },
  { immediate: true },
)

const $users = useUsers()
const users = ref<ListUserPayloadSchema>([])
const isLoadingUsers = ref(false)
const loadUsers = async () => {
  isLoadingUsers.value = true
  // a failed load keeps the recipients of the last opening, its error toast says what went wrong
  users.value = (await $users.apiList()) ?? users.value
  isLoadingUsers.value = false
}
// only those who can log in, the others would never see it
const recipientOptions = computed(() => {
  return users.value
    .filter(({ status }) => status === UserStatus.ACTIVE)
    .map(({ id, username }) => ({ title: username, value: id }))
    .sort((first, second) => first.title.localeCompare(second.title))
})
// loaded on every opening, so a user added meanwhile can be picked
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen && $users.isAllowedToList.value) {
      void loadUsers()
    }
  },
  { immediate: true },
)

const $announcements = useAnnouncements()
const targetOptions = ref<AnnouncementTargetOptionsPayloadSchema>({
  tournaments: [],
  permissionGroups: [],
  seatingPlans: [],
  seatingTables: [],
  seatingAreas: [],
  games: [],
})
const toOptions = (entries: { id: number; name: string }[]) => {
  return entries.map(({ id, name }) => ({ title: name, value: id }))
}
// A pending target that the options no longer list (a table of a plan that is not active, a game that lost its ETI ID)
// keeps its stored name, so its chip does not show a bare id.
const toOptionsWithPending = (
  entries: { id: number; name: string }[],
  kind: AnnouncementTargetKind,
) => {
  const listedIds = new Set(entries.map(({ id }) => id))
  const pending = (props.data?.targets ?? []).filter(
    (target) => target.kind === kind && !listedIds.has(target.id),
  )
  return toOptions([...entries, ...pending])
}
const loadTargets = async () => {
  const response = await $announcements.apiTargets()
  // a failed load keeps what was there, the announcement can still go to the users or everyone
  if (response) {
    targetOptions.value = response
  }
}
// loaded on every opening, so a plan or a tournament added meanwhile can be picked
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen) {
      void loadTargets()
    }
  },
  { immediate: true },
)

// A datetime-local with only the date or only the time filled has an empty value, and the announcement would go out
// at once, so the browser's own verdict on the half-filled input is read from the input.
const ruleCompleteDateTime = () => {
  const input = sendAtField.value?.$el.querySelector('input')
  if (input?.validity.badInput) {
    return $i18n.t('pages.announcements.dialog.sendAtIncomplete')
  }
  return true
}

// an edit keeps the entry pending, sending it at once is the button in the list
const ruleSendAtRequired = () => {
  if (!sendAt.value) {
    return $i18n.t('pages.announcements.dialog.sendAtEditIncomplete')
  }
  return true
}

// The field holds a wall clock time without a zone, which is the one of the party, not of the device.
const toIso = (localDateTime: string) => {
  if (!localDateTime) {
    return undefined
  }
  // The numbers are given to TZDate one by one, as it reads a string without an offset in the zone of the device.
  const [year, month, day, hour, minute] = localDateTime
    .split(/[-T:]/)
    .map(Number)
  // a plain Date, since the ISO string of a TZDate carries the offset of the party instead of Z
  const date = new Date(
    new TZDate(year, month - 1, day, hour, minute, timeZone.value),
  )
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}
const toSendAt = () => toIso(sendAt.value)

const toTargets = () => {
  const ofKind = (kind: AnnouncementTargetKind, ids: number[]) => {
    return ids.map((id): AnnouncementTarget => ({ kind, id }))
  }
  return [
    ...ofKind(AnnouncementTargetKind.TOURNAMENT, tournamentIds.value),
    ...ofKind(
      AnnouncementTargetKind.PERMISSION_GROUP,
      permissionGroupIds.value,
    ),
    ...ofKind(AnnouncementTargetKind.SEATING_PLAN, seatingPlanIds.value),
    ...ofKind(AnnouncementTargetKind.SEATING_TABLE, seatingTableIds.value),
    ...ofKind(AnnouncementTargetKind.SEATING_AREA, seatingAreaIds.value),
    ...ofKind(AnnouncementTargetKind.GAME, gameIds.value),
  ]
}

const hasTargets = computed(
  () => userIds.value.length > 0 || toTargets().length > 0,
)
// a targeted announcement cannot take over, so picking a recipient after the switch turns it off
watch(hasTargets, (isTargeted) => {
  if (isTargeted) {
    isTakeover.value = false
  }
})

// the durations the dialog offers, all within what the server takes (30 to 600)
const TAKEOVER_DURATIONS = [30, 60, 120, 300, 600]
const takeoverOptions = computed(() =>
  TAKEOVER_DURATIONS.map((seconds) => ({
    title:
      seconds < 60
        ? $i18n.t(
            'pages.announcements.dialog.takeoverSeconds',
            { n: seconds },
            seconds,
          )
        : $i18n.t(
            'pages.announcements.dialog.takeoverMinutes',
            { n: seconds / 60 },
            seconds / 60,
          ),
    value: seconds,
  })),
)

const isScheduledLater = computed(() => {
  const sendAtIso = toSendAt()
  return Boolean(sendAtIso && new Date(sendAtIso).getTime() > Date.now())
})
// An edit keeps the entry pending, so its repeat stays editable even when the time has passed: the scheduler sends it
// and moves it on.
const isRepeatShown = computed(() => isEdit.value || isScheduledLater.value)

const repeatModeOptions = computed(() => [
  {
    title: $i18n.t('pages.announcements.dialog.repeatNever'),
    value: RepeatMode.NEVER,
  },
  {
    title: $i18n.t('pages.announcements.dialog.repeatDaily'),
    value: RepeatMode.DAILY,
  },
  {
    title: $i18n.t('pages.announcements.dialog.repeatHoursOption'),
    value: RepeatMode.HOURS,
  },
])
// daily has its own entry, so the hours stop before the 24
const ruleRepeatHours = (value: string) => {
  const hours = Number(value)
  if (!Number.isInteger(hours) || hours < 1 || hours >= DAILY_HOURS) {
    return $i18n.t('pages.announcements.dialog.repeatHoursInvalid')
  }
  return true
}

const toRepeatHours = () => {
  switch (repeatMode.value) {
    case RepeatMode.NEVER:
      return undefined
    case RepeatMode.DAILY:
      return DAILY_HOURS
    case RepeatMode.HOURS:
      return Number(repeatHours.value)
    default: {
      const unreachable: never = repeatMode.value
      throw new Error(`Unhandled value ${JSON.stringify(unreachable)}`)
    }
  }
}
// The server reads a missing field as "never", for the full replace of an edit too. An end without a repeat is refused,
// so both go or none.
const repeatFields = () => {
  const repeatEveryHours = toRepeatHours()
  if (!isRepeatShown.value || repeatEveryHours === undefined) {
    return {}
  }
  const repeatUntilIso = toIso(repeatUntil.value)
  return {
    repeatEveryHours,
    ...(repeatUntilIso ? { repeatUntil: repeatUntilIso } : {}),
  }
}

// The button says what a save does, as empty pickers mean everyone and an empty or past time means now. An edit keeps
// "Edit", since it stays pending.
const primaryText = computed(() => {
  if (isEdit.value) {
    return undefined
  }
  const sendAtIso = toSendAt()
  if (sendAtIso && isScheduledLater.value) {
    return $i18n.t('pages.announcements.dialog.scheduleFor', {
      time: $i18n.d(new Date(sendAtIso), 'dateDayTime'),
    })
  }
  if (!userIds.value.length && !toTargets().length) {
    return $i18n.t('pages.announcements.dialog.sendToEveryoneNow')
  }
  return $i18n.t('pages.announcements.dialog.sendNow')
})

const takeoverField = () =>
  isTakeover.value && !hasTargets.value
    ? { takeoverSeconds: takeoverSeconds.value }
    : {}

const onSave = async () => {
  const targets = toTargets()
  const sendAtIso = toSendAt()
  // The picked users go as `userIds`, which the route counts as targets of the kind user without the limit on `targets`.
  const response = await $announcements.apiCreate({
    message: message.value,
    ...(userIds.value.length ? { userIds: userIds.value } : {}),
    ...(targets.length ? { targets } : {}),
    ...takeoverField(),
    ...(sendAtIso ? { sendAt: sendAtIso } : {}),
    ...repeatFields(),
  })
  // an immediate one whose targets resolved to nobody answers without ids and counts as sent
  if (response) {
    $emit('save')
    reset()
    isDialogOpen.value = false
  }
}

const onEdit = async () => {
  const sendAtIso = toSendAt()
  if (!props.data || !sendAtIso) {
    return
  }
  const targets = toTargets()
  // An entry that went out, moved on or is gone is refused; the form would only hold the old state, so the dialog
  // closes and the list reloads, while the toast says why.
  const refusal = { isStale: false }
  const response = await $announcements.apiScheduledEdit(
    props.data.id,
    {
      message: message.value,
      ...(userIds.value.length ? { userIds: userIds.value } : {}),
      ...(targets.length ? { targets } : {}),
      ...takeoverField(),
      sendAt: sendAtIso,
      expectedSendAt: filledSendAt,
      ...repeatFields(),
    },
    (code) => {
      refusal.isStale =
        code === 'scheduledAnnouncementMoved' || code === 'notFound'
      return false
    },
  )
  if (response || refusal.isStale) {
    $emit('edit')
    reset()
    isFilledFromEntry = false
    isDialogOpen.value = false
  }
}
</script>
