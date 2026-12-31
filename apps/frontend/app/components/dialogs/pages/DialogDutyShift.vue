<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.duty.dialog.header')"
    :edit-title="$t('pages.duty.dialog.editHeader')"
    :is-edit="isEdit"
    :is-primary-disabled="isRepeat && !isSeriesValid"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.duty.dialog.title')"
            :counter="DUTY_TITLE_MAX_LENGTH"
            :maxlength="DUTY_TITLE_MAX_LENGTH"
            :rules="[ruleRequireText]"
            data-testid="duty-dialog-title"
          />
        </VCol>
        <VCol v-if="!isRepeat" cols="12">
          <!-- searchable, as a party has a hundred users; cleared, the shift is free for anyone to take -->
          <VAutocomplete
            v-model="model.userId"
            name="userId"
            :label="$t('pages.duty.dialog.user')"
            :placeholder="$t('pages.duty.dialog.unassigned')"
            persistent-placeholder
            :items="pickerItems"
            item-title="displayName"
            item-value="id"
            clearable
            data-testid="duty-dialog-user"
          >
            <template #item="{ props: itemProps, item }">
              <VListItem
                v-bind="itemProps"
                role="option"
                :subtitle="preferencesOf(item)"
                data-testid="duty-picker-item"
              >
                <template v-if="isOverlap(item)" #append>
                  <VIcon
                    :icon="mdiAlert"
                    color="warning"
                    :title="$t('pages.duty.picker.overlapShift')"
                    :aria-label="$t('pages.duty.picker.overlapShift')"
                    data-testid="duty-picker-overlap"
                  />
                </template>
              </VListItem>
            </template>
          </VAutocomplete>
        </VCol>
        <VCol cols="12" sm="6">
          <!-- the native picker knows no zone, its value is read as a wall clock of the party's zone -->
          <VTextField
            v-model="model.start"
            name="start"
            type="datetime-local"
            :label="$t('pages.duty.dialog.start')"
            :hint="$t('form.partyTimeZoneHint', { timeZone })"
            persistent-hint
            :rules="[ruleRequire]"
            data-testid="duty-dialog-start"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            ref="endField"
            v-model="model.end"
            name="end"
            type="datetime-local"
            :label="$t('pages.duty.dialog.end')"
            :rules="[ruleRequire, ruleEndAfterStart]"
            data-testid="duty-dialog-end"
          />
        </VCol>
        <VCol v-if="isRepeat" cols="12" class="text-body-2">
          {{ $t('pages.duty.dialog.noHolder') }}
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.note"
            name="note"
            :label="$t('pages.duty.dialog.note')"
            :counter="DUTY_NOTE_MAX_LENGTH"
            :maxlength="DUTY_NOTE_MAX_LENGTH"
            rows="2"
            auto-grow
            data-testid="duty-dialog-note"
          />
        </VCol>
        <!-- a series is made, not edited, and only by who may make one -->
        <VCol v-if="!isEdit && $duty.isAllowedToCreateSeries.value" cols="12">
          <VSwitch
            v-model="isRepeat"
            :label="$t('pages.duty.dialog.repeat')"
            color="primary"
            density="compact"
            hide-details
            data-testid="duty-dialog-repeat"
          />
        </VCol>
        <template v-if="isRepeat">
          <VCol cols="12" class="text-body-2" data-testid="duty-series-length">
            {{ $t('pages.duty.dialog.length', { minutes: durationMinutes }) }}
          </VCol>
          <VCol cols="12" sm="6">
            <VSwitch
              v-model="isBackToBack"
              :label="$t('pages.duty.dialog.backToBack')"
              color="primary"
              density="compact"
              hide-details
              data-testid="duty-series-back-to-back"
            />
          </VCol>
          <VCol v-if="!isBackToBack" cols="12" sm="6">
            <VTextField
              v-model.number="intervalInput"
              name="interval"
              type="number"
              :min="15"
              :step="15"
              :label="$t('pages.duty.dialog.interval')"
              data-testid="duty-series-interval"
            />
          </VCol>
          <VCol cols="12" sm="6">
            <VRadioGroup
              v-model="endMode"
              :label="$t('pages.duty.dialog.endMode')"
              density="compact"
              hide-details
              data-testid="duty-series-end-mode"
            >
              <VRadio
                value="lastStart"
                :label="$t('pages.duty.dialog.byLastStart')"
              />
              <VRadio value="count" :label="$t('pages.duty.dialog.byCount')" />
            </VRadioGroup>
          </VCol>
          <VCol cols="12" sm="6">
            <VTextField
              v-if="endMode === 'lastStart'"
              v-model="lastStartInput"
              name="lastStart"
              type="datetime-local"
              :label="$t('pages.duty.dialog.lastStart')"
              data-testid="duty-series-last-start"
              @update:model-value="isLastStartTyped = true"
            />
            <VTextField
              v-else
              v-model.number="countInput"
              name="count"
              type="number"
              :min="1"
              :max="DUTY_SERIES_MAX_SHIFTS"
              :label="$t('pages.duty.dialog.count')"
              data-testid="duty-series-count"
            />
          </VCol>
          <VCol cols="12" data-testid="duty-series-preview">
            <div class="text-subtitle-2">
              {{ $t('pages.duty.dialog.preview') }}
            </div>
            <VAlert
              v-if="seriesShifts.length === 0"
              type="warning"
              variant="tonal"
              density="compact"
              data-testid="duty-series-none"
            >
              {{ $t('pages.duty.dialog.none') }}
            </VAlert>
            <VAlert
              v-else-if="isTooMany"
              type="warning"
              variant="tonal"
              density="compact"
              data-testid="duty-series-too-many"
            >
              {{
                $t('pages.duty.dialog.tooMany', { max: DUTY_SERIES_MAX_SHIFTS })
              }}
            </VAlert>
            <VAlert
              v-else-if="isAfterPartyEnd"
              type="warning"
              variant="tonal"
              density="compact"
              data-testid="duty-series-after-end"
            >
              {{ $t('pages.duty.dialog.afterEnd') }}
            </VAlert>
            <ul v-else class="duty-series-preview">
              <li
                v-for="{ start, end } in seriesShifts"
                :key="start.getTime()"
                data-testid="duty-series-shift"
              >
                {{ formatShift(start, end) }}
              </li>
            </ul>
          </VCol>
        </template>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { mdiAlert } from '@mdi/js'
import { TZDate } from '@date-fns/tz'
import {
  addDays,
  addHours,
  format,
  isValid,
  parseISO,
  startOfHour,
} from 'date-fns'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useDuty from '~/composables/pages/general/useDuty'
import useTimeZone from '~/composables/useTimeZone'
import useSettings from '~/composables/useSettings'
import { fromDateTimeField, toDateTimeField } from '~/utils/wallClock'
import {
  buildSeriesShifts,
  DUTY_SERIES_MAX_SHIFTS,
} from '@repo/shared/src/api/general/duty/dutySeries'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { AllDutyAvailability } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'
import { rankDutyHelpers } from '@repo/shared/src/api/general/duty/rankDutyHelpers'
import type { DutyUserEntry } from '@repo/shared/src/api/general/duty/dutyUsers.schema'
import {
  DUTY_NOTE_MAX_LENGTH,
  DUTY_TITLE_MAX_LENGTH,
} from '@repo/shared/src/api/general/duty/dutyFields.schema'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  data?: DutyShiftEntry
  // everyone's entered times and the shifts of the rota, which order the picker and mark who is busy
  availability?: AllDutyAvailability
  shifts?: readonly DutyShiftEntry[]
}

// A subheader or a user of the picker. A subheader carries its text in displayName, the field the picker's item-title reads.
type PickerItem =
  | { type: 'subheader'; displayName: string }
  | {
      id: number
      displayName: string
      preferences: string
      overlapShift: boolean
    }

interface DutyForm {
  title: string
  userId: number | null
  // the wall clock of the datetime-local field in the party's zone, e.g. "2019-11-22T15:00"
  start: string
  end: string
  note: string
}

const props = withDefaults(defineProps<Props>(), {
  data: undefined,
  availability: () => [],
  shifts: () => [],
})
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const { timeZone, inTimeZone } = useTimeZone()
const { settings } = useSettings()

const isEdit = computed(() => Boolean(props.data))

const toLocalDateTime = (date: Date) => toDateTimeField(date, timeZone.value)
// The instant of a field's wall clock, an invalid date for an empty or unreadable one
const instantOf = (value: string) => fromDateTimeField(value, timeZone.value)

const createEmptyForm = (): DutyForm => {
  // The hour starts in the party's zone, which differs from the device's by more than whole hours in some zones.
  const start = new Date(
    startOfHour(addHours(new Date(), 1), { in: inTimeZone.value }).getTime(),
  )
  return {
    title: '',
    userId: null,
    start: toLocalDateTime(start),
    end: toLocalDateTime(addHours(start, 2)),
    note: '',
  }
}
const model = ref<DutyForm>(createEmptyForm())

// The series: the length is the one of the dialog's start and end, the interval defaults to back to back, and a count
// is turned into the last start in the party's zone, as the route builds the shifts in it as well.
const isRepeat = ref(false)
const isBackToBack = ref(true)
const intervalInput = ref(0)
const endMode = ref<'lastStart' | 'count'>('lastStart')
const lastStartInput = ref('')
const isLastStartTyped = ref(false)
const countInput = ref(1)

const durationMinutes = computed(() =>
  Math.round(
    (instantOf(model.value.end).getTime() -
      instantOf(model.value.start).getTime()) /
      60_000,
  ),
)
const intervalMinutes = computed(() =>
  isBackToBack.value ? durationMinutes.value : intervalInput.value,
)

const lastStartDate = computed(() => {
  const first = instantOf(model.value.start)
  if (endMode.value === 'lastStart') {
    return instantOf(lastStartInput.value)
  }
  const zoned = new TZDate(first, timeZone.value)
  zoned.setMinutes(
    zoned.getMinutes() + (countInput.value - 1) * intervalMinutes.value,
  )
  return new Date(zoned.getTime())
})

const isSeriesInputValid = computed(
  () =>
    Number.isInteger(durationMinutes.value) &&
    durationMinutes.value >= 15 &&
    durationMinutes.value <= 1440 &&
    Number.isInteger(intervalMinutes.value) &&
    intervalMinutes.value >= 15 &&
    intervalMinutes.value <= 10080 &&
    !Number.isNaN(instantOf(model.value.start).getTime()) &&
    !Number.isNaN(lastStartDate.value.getTime()) &&
    (endMode.value === 'lastStart' ||
      (Number.isInteger(countInput.value) && countInput.value >= 1)),
)

const seriesShifts = computed(() =>
  isRepeat.value && isSeriesInputValid.value
    ? buildSeriesShifts(
        {
          title: model.value.title,
          note: null,
          firstStart: instantOf(model.value.start),
          lastStart: lastStartDate.value,
          durationMinutes: durationMinutes.value,
          intervalMinutes: intervalMinutes.value,
        },
        timeZone.value,
      )
    : [],
)
// The builder stops one past the maximum, so one more than it means too many.
const isTooMany = computed(
  () => seriesShifts.value.length > DUTY_SERIES_MAX_SHIFTS,
)
// Like the server's `partyWindow`: the party ends at 00:00 of the day after the `lanPartyEnd` day in the party's zone.
// The setting is a date, which the settings read as the UTC midnight of that day, so only its date part counts.
const partyEnd = computed(() => {
  const { lanPartyEnd } = settings.value.config
  if (Number.isNaN(lanPartyEnd.getTime())) {
    return null
  }
  const endDay = parseISO(lanPartyEnd.toISOString().slice(0, 10), {
    in: inTimeZone.value,
  })
  if (!isValid(endDay)) {
    return null
  }
  return new Date(addDays(endDay, 1, { in: inTimeZone.value }).getTime())
})
const isAfterPartyEnd = computed(() => {
  const lastShift = seriesShifts.value.at(-1)
  return (
    lastShift !== undefined &&
    partyEnd.value !== null &&
    lastShift.end.getTime() > partyEnd.value.getTime()
  )
})
const isSeriesValid = computed(
  () =>
    seriesShifts.value.length > 0 && !isTooMany.value && !isAfterPartyEnd.value,
)

const formatShift = (start: Date, end: Date) =>
  `${format(start, 'yyyy-MM-dd HH:mm', { in: inTimeZone.value })} – ${format(end, 'HH:mm', { in: inTimeZone.value })}`

const resetSeries = () => {
  isRepeat.value = false
  isBackToBack.value = true
  intervalInput.value = 0
  endMode.value = 'lastStart'
  lastStartInput.value = ''
  isLastStartTyped.value = false
  countInput.value = 1
}

// The interval and the last start follow the dialog's first shift until the planner types their own.
watch(isBackToBack, (isOn) => {
  if (!isOn && !intervalInput.value) {
    intervalInput.value = durationMinutes.value
  }
})
watch(isRepeat, (isOn) => {
  if (isOn && !lastStartInput.value) {
    lastStartInput.value = model.value.start
  }
})
// Until the planner types a last start, it stays on the first one, so moving the start does not leave it behind.
watch(
  () => model.value.start,
  (start) => {
    if (isRepeat.value && !isLastStartTyped.value) {
      lastStartInput.value = start
    }
  },
)

// the server refuses titles of only spaces as well
const ruleRequireText = (value: string) => ruleRequire(value.trim())
const ruleEndAfterStart = (value: string) =>
  !value ||
  !model.value.start ||
  instantOf(value) > instantOf(model.value.start) ||
  $i18n.t('pages.duty.dialog.endAfterStart')

// A field is validated when its own value changes, so an error under the end would stay after the start is moved
// before it, and a start moved past the end would show none until the save.
const endField = useTemplateRef<{ validate: () => Promise<string[]> }>(
  'endField',
)
watch(
  () => model.value.start,
  () => {
    if (model.value.end) {
      void endField.value?.validate()
    }
  },
)

// The names come from the duty route, which the planners may read, not from the user admin list, which a planner
// who is no admin is refused.
const $duty = useDuty()
const users = ref<DutyUserEntry[]>([])
const loadUsers = async () => {
  users.value = await $duty.apiUsers()
}
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen) {
      void loadUsers()
    }
  },
  { immediate: true },
)

// The route lists the active users only, so the person a shift went to before they were deactivated is added from
// the shift itself, otherwise the field would show a bare id.
const userItems = computed(() => {
  const assigned = props.data?.user
  return assigned && !users.value.some(({ id }) => id === assigned.id)
    ? [...users.value, assigned]
    : users.value
})

// Who can hold the shift as it is edited now: the ones available for all of it first, then the ones for a part, then
// the rest. Without any entered time the order stays the route's and no subheader is shown.
const pickerItems = computed((): PickerItem[] => {
  const ranked = rankDutyHelpers(
    {
      id: props.data?.id ?? null,
      start: instantOf(model.value.start),
      end: instantOf(model.value.end),
    },
    userItems.value.map(({ id }) => ({ userId: id })),
    props.availability,
    props.shifts.map(({ id, user, start, end }) => ({
      id,
      userId: user?.id ?? null,
      start: new Date(start),
      end: new Date(end),
    })),
  )
  const toItem = ({
    userId,
    overlapShift,
    preferences,
  }: (typeof ranked)[number]): PickerItem => ({
    id: userId,
    displayName:
      userItems.value.find(({ id }) => id === userId)?.displayName ?? '',
    preferences,
    overlapShift,
  })
  const groups = [
    { cover: 'full', title: $i18n.t('pages.duty.picker.available') },
    { cover: 'partial', title: $i18n.t('pages.duty.picker.partial') },
    { cover: 'none', title: $i18n.t('pages.duty.picker.others') },
  ] as const
  if (ranked.every(({ cover }) => cover === 'none')) {
    return ranked.map(toItem)
  }
  return groups.flatMap(({ cover, title }) => {
    const members = ranked.filter((helper) => helper.cover === cover)
    return members.length
      ? [
          { type: 'subheader' as const, displayName: title },
          ...members.map(toItem),
        ]
      : []
  })
})

const preferencesOf = (item: PickerItem) =>
  'preferences' in item && item.preferences ? item.preferences : undefined
const isOverlap = (item: PickerItem) =>
  'overlapShift' in item && item.overlapShift

const toBody = () => ({
  title: model.value.title.trim(),
  userId: model.value.userId,
  start: instantOf(model.value.start).toISOString(),
  end: instantOf(model.value.end).toISOString(),
  note: model.value.note.trim(),
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const onSaveSeries = async () => {
  if (!isSeriesValid.value) {
    return
  }
  const success = await $duty.createSeries({
    title: model.value.title.trim(),
    note: model.value.note.trim(),
    firstStart: instantOf(model.value.start).toISOString(),
    lastStart: lastStartDate.value.toISOString(),
    durationMinutes: durationMinutes.value,
    intervalMinutes: intervalMinutes.value,
  })
  if (success) {
    $emit('save')
    model.value = createEmptyForm()
    resetSeries()
    dialogClose()
  }
}

const onSave = async () => {
  if (!(instantOf(model.value.end) > instantOf(model.value.start))) {
    return
  }
  if (isRepeat.value) {
    await onSaveSeries()
    return
  }
  const success = await $duty.create(toBody())
  if (success) {
    $emit('save')
    model.value = createEmptyForm()
    dialogClose()
  }
}

// Each opening starts from the shift, so an edit a cancel discarded never comes back with the next save, or from an
// empty form, whose default start is the next hour, which a dialog left alive since an earlier opening has outlived.
useFillOnOpen(props, (shift) => {
  resetSeries()
  model.value = shift
    ? {
        title: shift.title,
        userId: shift.user?.id ?? null,
        start: toLocalDateTime(new Date(shift.start)),
        end: toLocalDateTime(new Date(shift.end)),
        note: shift.note ?? '',
      }
    : createEmptyForm()
})

const onEdit = async () => {
  if (!(instantOf(model.value.end) > instantOf(model.value.start))) {
    return
  }
  const { data } = props
  if (!data) {
    return
  }
  // The holder the dialog loaded, so the server refuses the save when a take or another edit came first
  const result = await $duty.update(data.id, {
    ...toBody(),
    expectedUserId: data.user?.id ?? null,
  })
  if (result === 'failed') {
    return
  }
  // A refusal reloaded only the dialog's own list, so the page reloads its list too to show the new holder, also when
  // the take's live update was missed; the form would still save the old one, so it closes
  $emit('edit')
  dialogClose()
}
</script>

<style lang="scss" scoped>
.duty-series-preview {
  max-height: 12rem;
  padding-left: 1.25rem;
  overflow-y: auto;
}
</style>
