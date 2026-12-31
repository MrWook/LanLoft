<template>
  <VRow>
    <VCol cols="6">
      <VSelect
        v-model="select.day"
        :name="`${name}Day`"
        :items="days"
        :label="$t(`pages.timetable.dialog.${name}Day`)"
        :rules="[ruleRequire]"
        :data-testId="`select-${name}-day`"
      />
    </VCol>

    <VCol cols="6">
      <VAutocomplete
        v-model="select.time"
        :name="`${name}Time`"
        :label="$t(`pages.timetable.dialog.${name}Time`)"
        :items="times"
        :rules="[ruleRequire, ...valueRules]"
        :data-testId="`autocomplete-${name}-time`"
      />
    </VCol>
  </VRow>
</template>
<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFormRules from '~/composables/utils/useFormRules'
import useTimeZone from '~/composables/useTimeZone'
import { eachPartyDay, fromWallClock, toWallClock } from '~/utils/wallClock'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue?: string
  start: Date
  end: Date
  name: string
  // further rules on the whole value, shown at the time, e.g. that the end comes after the start
  rules?: readonly ((value: string | undefined) => true | string)[]
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: undefined,
  rules: () => [],
})
const model = useModelWrapper<string>(props)
const $i18n = useI18n()
const { timeZone } = useTimeZone()

const select = ref({
  day: '',
  time: '',
})

const toValue = (day: string, time: string) => {
  return fromWallClock(`${day} ${time}`, timeZone.value).toISOString()
}

// The field holds the time only, so the further rules get the whole value it makes with the chosen day. It is built
// from the time the field checks, as the model may not have taken it over yet.
const valueRules = computed(() =>
  props.rules.map((rule) => (time: unknown) => {
    const { day } = select.value
    if (!day || typeof time !== 'string' || !time) {
      return rule(undefined)
    }
    return rule(toValue(day, time))
  }),
)

// The party days are calendar days held as midnight UTC, so they are counted and named in UTC: in the device's zone
// a party west of Greenwich would start a day early, and in the party's zone a label could name another day than its
// value. The time of day typed for a day is in the party's zone, see toDayAndTime.
const days = computed(() =>
  eachPartyDay(props.start, props.end).map((day) => ({
    title: $i18n.d(new Date(day), { key: 'weekDay', timeZone: 'UTC' }),
    value: day,
  })),
)

const times = computed(() => {
  const temp = []
  for (let i = 0; i < 24; i += 1) {
    let hour: number | string = i
    if (hour < 10) {
      hour = `0${hour}`
    }
    temp.push(...[`${hour}:00`, `${hour}:15`, `${hour}:30`, `${hour}:45`])
  }
  return temp
})

// The selected day and time of a value in the zone of the party, the one the timetable shows, e.g. ['2026-10-17',
// '14:30']. In the device's zone an attendee abroad would see other times than the timetable.
const toDayAndTime = (value?: string) => {
  if (!value) {
    return ['', '']
  }
  return toWallClock(new Date(value), timeZone.value).split(' ')
}

watch(
  select,
  (newValue) => {
    if (!newValue.day || !newValue.time) {
      return
    }
    // only emit choices, not the value the fields were just filled with
    const [day, time] = toDayAndTime(model.value)
    if (newValue.day === day && newValue.time === time) {
      return
    }
    model.value = toValue(newValue.day, newValue.time)
  },
  { deep: true },
)

watch(
  model,
  (newValue) => {
    const [day, time] = toDayAndTime(newValue)
    select.value.day = day
    select.value.time = time
  },
  { immediate: true },
)
</script>
