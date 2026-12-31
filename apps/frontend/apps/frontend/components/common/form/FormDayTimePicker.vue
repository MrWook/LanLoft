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
        :rules="[ruleRequire]"
        :data-testId="`autocomplete-${name}-time`"
      />
    </VCol>
  </VRow>
</template>
<script lang="ts" setup>
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { eachDayOfInterval, format } from 'date-fns'
import { tz } from '@date-fns/tz'
import useFormRules from '~/composables/utils/useFormRules'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue?: string
  start: Date
  end: Date
  name: string
}

const props = defineProps<Props>()
const model = useModelWrapper<string>(props)
const $i18n = useI18n()

const select = ref({
  day: '',
  time: '',
})

// The party days are calendar days held as midnight UTC, so they are counted and named in UTC: in the device's zone
// a party west of Greenwich would start a day early, and in the party's zone a label could name another day than its
// value. The time of day typed for a day stays in the device's zone, see toDayAndTime.
const days = computed(() => {
  const result = eachDayOfInterval(
    { start: props.start, end: props.end },
    { in: tz('UTC') },
  )
  return result.map((entry) => ({
    title: $i18n.d(entry, {
      key: 'weekDay',
      timeZone: 'UTC',
    }),
    value: format(entry, 'yyyy-MM-dd'),
  }))
})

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

// The selected day and time of a value, e.g. ['2026-10-17', '14:30']
const toDayAndTime = (value?: string) => {
  if (!value) {
    return ['', '']
  }
  return format(new Date(value), 'yyyy-MM-dd HH:mm').split(' ')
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
    model.value = new Date(
      `${newValue.day}T${newValue.time}:00.000`,
    ).toISOString()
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
