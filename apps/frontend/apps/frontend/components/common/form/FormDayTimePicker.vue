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
import { ruleRequire } from '~/utils/formRules'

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

const days = computed(() => {
  const result = eachDayOfInterval({
    start: props.start,
    end: props.end,
  })
  return result.map((entry) => ({
    title: $i18n.d(entry, {
      key: 'weekDay',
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

const stopWatching = ref(false)
watch(
  select,
  (newValue) => {
    if (newValue.day && newValue.time) {
      stopWatching.value = true
      console.log('HELLO_SUCH_WATCHERING', newValue)
      model.value = new Date(
        `${newValue.day}T${newValue.time}:00.000`,
      ).toISOString()
      setTimeout(() => {
        stopWatching.value = false
      }, 1000)
    }
  },
  { deep: true },
)

watch(
  model,
  (newValue) => {
    if (stopWatching.value) {
      return
    }
    if (newValue) {
      const formatted = format(new Date(newValue), 'yyyy-MM-dd HH:mm')
      const temp = formatted.split(' ')
      select.value.day = temp[0]
      const timeSplit = temp[1].split(':')
      select.value.time = [timeSplit[0], timeSplit[1]].join(':')
    } else {
      select.value.day = ''
      select.value.time = ''
    }
  },
  { deep: true, immediate: true },
)
</script>
