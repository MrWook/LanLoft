<template>
  <LayoutWidget
    :title="$t('pages.duty.availability.header')"
    wrap-title
    data-testid="duty-availability-card"
  >
    <template #widget-content>
      <p class="text-body-2 mb-4">{{ $t('pages.duty.availability.hint') }}</p>

      <VAlert
        v-if="isRefused"
        type="error"
        variant="tonal"
        class="mb-4"
        data-testid="duty-availability-refusal"
      >
        {{ $t('fetch.errors.dutyAvailabilityInvalid') }}
      </VAlert>

      <!-- Nothing is editable before the own entry is there: a save then would replace it with an empty form. -->
      <VAlert
        v-if="$availability.isOwnFailed.value"
        type="error"
        variant="tonal"
        class="mb-4"
        data-testid="duty-availability-load-failed"
      >
        {{ $t('pages.duty.availability.loadFailed') }}
        <template #append>
          <VBtn
            variant="text"
            data-testid="duty-availability-retry"
            @click="$availability.loadOwn"
          >
            {{ $t('pages.duty.availability.retry') }}
          </VBtn>
        </template>
      </VAlert>
      <VProgressLinear
        v-else-if="!$availability.isOwnLoaded.value"
        indeterminate
        class="mb-4"
        data-testid="duty-availability-loading"
      />

      <template v-if="$availability.isOwnLoaded.value">
        <ul class="availability-rows">
          <li
            v-for="(row, index) in rows"
            :key="row.key"
            class="availability-row"
            data-testid="duty-availability-row"
          >
            <VSelect
              v-model="row.day"
              :items="dayItems"
              :label="$t('pages.duty.availability.day')"
              density="compact"
              hide-details="auto"
              data-testid="duty-availability-day"
            />
            <VSelect
              v-model="row.start"
              :items="startItems"
              :label="$t('pages.duty.availability.from')"
              density="compact"
              hide-details="auto"
              data-testid="duty-availability-start"
            />
            <VSelect
              v-model="row.end"
              :items="endItems"
              :label="$t('pages.duty.availability.to')"
              :error-messages="errorsOf(row)"
              density="compact"
              hide-details="auto"
              data-testid="duty-availability-end"
            />
            <VTextField
              v-model="row.note"
              :label="$t('pages.duty.availability.note')"
              :maxlength="DUTY_AVAILABILITY_NOTE_MAX_LENGTH"
              density="compact"
              hide-details="auto"
              data-testid="duty-availability-note"
            />
            <VBtn
              :icon="mdiDelete"
              variant="text"
              size="small"
              :aria-label="$t('pages.duty.availability.remove')"
              data-testid="duty-availability-remove"
              @click="removeRow(index)"
            />
          </li>
        </ul>

        <VBtn
          :prepend-icon="mdiPlus"
          variant="tonal"
          size="small"
          class="mt-2"
          :disabled="rows.length >= DUTY_AVAILABILITY_MAX_RANGES"
          data-testid="duty-availability-add"
          @click="addRow"
        >
          {{ $t('pages.duty.availability.add') }}
        </VBtn>
        <div
          v-if="rows.length >= DUTY_AVAILABILITY_MAX_RANGES"
          class="text-caption mt-1"
        >
          {{ $t('pages.duty.availability.maxRanges') }}
        </div>

        <VTextarea
          v-model="preferences"
          :label="$t('pages.duty.availability.preferences')"
          :hint="$t('pages.duty.availability.preferencesHint')"
          persistent-hint
          :counter="DUTY_PREFERENCES_MAX_LENGTH"
          :maxlength="DUTY_PREFERENCES_MAX_LENGTH"
          rows="2"
          auto-grow
          class="mt-4"
          data-testid="duty-availability-preferences"
        />
      </template>

      <div class="d-flex justify-end mt-4">
        <VBtn
          color="primary"
          :loading="isSaving"
          :disabled="!isValid || !$availability.isOwnLoaded.value"
          data-testid="duty-availability-save"
          @click="onSave"
        >
          {{ $t('pages.duty.availability.save') }}
        </VBtn>
      </div>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiDelete, mdiPlus } from '@mdi/js'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import useDutyAvailability from '~/composables/pages/general/useDutyAvailability'
import useSettings from '~/composables/useSettings'
import useTimeZone from '~/composables/useTimeZone'
import {
  AVAILABILITY_STEP,
  MINUTES_PER_DAY,
  formatMinutes,
  toRanges,
  toRows,
} from '~/utils/dutyAvailabilityRows'
import { eachPartyDay } from '~/utils/wallClock'
import {
  DUTY_AVAILABILITY_MAX_RANGES,
  DUTY_AVAILABILITY_NOTE_MAX_LENGTH,
  DUTY_PREFERENCES_MAX_LENGTH,
} from '@repo/shared/src/api/general/duty/dutyAvailability.schema'

interface FormRow {
  key: number
  day: string
  start: number
  end: number
  note: string
}

const $i18n = useI18n()
const { timeZone } = useTimeZone()
const { settings } = useSettings()
const $availability = useDutyAvailability()

onMounted($availability.loadOwn)

const rows = ref<FormRow[]>([])
const preferences = ref('')
let nextKey = 0
const isRefused = ref(false)
const isSaving = ref(false)

// the times the party's zone gives on a day, the half hours the API accepts
const startItems = computed(() =>
  Array.from(
    { length: MINUTES_PER_DAY / AVAILABILITY_STEP },
    (_, index) => index * AVAILABILITY_STEP,
  ).map((minutes) => ({ title: formatMinutes(minutes), value: minutes })),
)
const endItems = computed(() =>
  startItems.value
    .map(({ value }) => value + AVAILABILITY_STEP)
    .map((minutes) => ({ title: formatMinutes(minutes), value: minutes })),
)

// The party days are held as midnight UTC, so they are named in UTC like the timetable's day select. A day a saved
// range sits on stays selectable when the party's dates moved since.
const dayItems = computed(() => {
  const { lanPartyStart, lanPartyEnd } = settings.value.config
  const partyDays = Number.isNaN(lanPartyStart.getTime())
    ? []
    : eachPartyDay(lanPartyStart, lanPartyEnd)
  const days = [...new Set([...partyDays, ...rows.value.map(({ day }) => day)])]
  return days.sort().map((day) => ({
    title: $i18n.d(new Date(day), { key: 'weekDay', timeZone: 'UTC' }),
    value: day,
  }))
})

// The form takes over the saved entry, which is the first load and the answer to a save.
watch(
  () => $availability.own.value,
  (own) => {
    rows.value = toRows(own.ranges, timeZone.value).map((row) => {
      nextKey += 1
      return { ...row, key: nextKey }
    })
    preferences.value = own.preferences
  },
  { immediate: true },
)

const addRow = () => {
  const last = rows.value.at(-1)
  nextKey += 1
  // A row after 24:00 starts on the next party day, as the same day would overlap the row before it.
  const days = dayItems.value.map(({ value }) => value)
  const dayAfterLast =
    last?.end === MINUTES_PER_DAY
      ? days.at(days.indexOf(last.day) + 1)
      : undefined
  const day = dayAfterLast ?? last?.day ?? days.at(0) ?? ''
  const start = last ? last.end % MINUTES_PER_DAY : 9 * 60
  rows.value.push({
    key: nextKey,
    day,
    start,
    end: Math.min(start + 3 * 60, MINUTES_PER_DAY),
    note: '',
  })
}

const removeRow = (index: number) => {
  rows.value.splice(index, 1)
}

// The rows as minutes on one timeline of wall clock days, which is enough to tell whether two rows overlap.
const absolute = ({ day, start, end }: FormRow) => {
  const base = Date.parse(`${day}T00:00:00.000Z`) / 60_000
  return { start: base + start, end: base + end }
}

const overlapping = computed(() => {
  const checked = rows.value.filter(
    (row) => row.day !== '' && row.end > row.start,
  )
  return new Set(
    checked
      .filter((row) =>
        checked.some((other) => {
          const [a, b] = [absolute(row), absolute(other)]
          return other !== row && a.start < b.end && b.start < a.end
        }),
      )
      .map(({ key }) => key),
  )
})

const errorsOf = (row: FormRow) => [
  ...(row.end > row.start
    ? []
    : [$i18n.t('pages.duty.availability.endAfterStart')]),
  ...(overlapping.value.has(row.key)
    ? [$i18n.t('pages.duty.availability.overlaps')]
    : []),
]

const isValid = computed(
  () =>
    rows.value.every(({ day, start, end }) => day !== '' && end > start) &&
    overlapping.value.size === 0,
)

const onSave = async () => {
  isRefused.value = false
  isSaving.value = true
  try {
    const result = await $availability.save({
      ranges: toRanges(rows.value, timeZone.value),
      preferences: preferences.value.trim(),
    })
    isRefused.value = result === 'invalid'
  } finally {
    isSaving.value = false
  }
}
</script>

<style lang="scss" scoped>
.availability-rows {
  padding: 0;
  margin: 0;
  list-style: none;
}

.availability-row {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
  align-items: start;
  padding: 8px 0;
}

// the note takes the line below the three selects, the remove button sits next to it
.availability-row > :nth-child(4) {
  grid-column: 1 / 3;
}

@media (min-width: 960px) {
  .availability-row {
    grid-template-columns: 1.4fr 1fr 1fr 2fr auto;
  }

  .availability-row > :nth-child(4) {
    grid-column: auto;
  }
}
</style>
