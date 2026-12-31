<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.timetable.dialog.header')"
    :edit-title="$t('pages.timetable.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.timetable.dialog.title')"
            :rules="[ruleRequire]"
          />
        </VCol>
        <VCol cols="12">
          <!-- optional, since an entry like dinner needs no more than its title -->
          <VTextarea
            v-model="model.details"
            name="details"
            :label="$t('pages.timetable.dialog.details')"
            rows="2"
            auto-grow
          />
        </VCol>
      </VRow>

      <FormDayTimePicker
        v-model="model.start"
        :start="start"
        :end="end"
        name="start"
      />
      <FormDayTimePicker
        v-model="model.end"
        :start="start"
        :end="end"
        :rules="[ruleEndAfterStart]"
        name="end"
      />
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import FormDayTimePicker from '~/components/common/form/FormDayTimePicker.vue'
import useFormRules from '~/composables/utils/useFormRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useSettings from '~/composables/useSettings'
import useTimeZone from '~/composables/useTimeZone'
import { fromWallClock } from '~/utils/wallClock'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { CreateTimetableBodySchema } from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'

const { ruleRequire } = useFormRules()
const $i18n = useI18n()

const { settings } = useSettings()

interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: TimetableActivity
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'save': [entry: TimetableActivity]
  'edit': [entry: TimetableActivity]
  'changed': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const start = computed(() => {
  return settings.value.config.lanPartyStart
})
const end = computed(() => {
  return settings.value.config.lanPartyEnd
})
const isEdit = computed(() => {
  return Boolean(props.data)
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const model = ref<CreateTimetableBodySchema>({
  title: '',
  details: '',
  start: '',
  end: '',
})

const resetForm = () => {
  model.value = {
    title: '',
    details: '',
    start: '',
    end: '',
  }
}

// An entry usually lasts about an hour, so the end follows the first start until it is set, and an end before the start
// is told at the field rather than by the server's refusal.
// An hour after a late start on the last party day would fall on a day the picker does not offer, so such an end stops
// at the last time of that day (23:45 in the party's zone), and a start at that time leaves the end to be chosen.
const { timeZone } = useTimeZone()
watch(
  () => model.value.start,
  (newStart) => {
    const startTime = Date.parse(newStart)
    if (model.value.end || Number.isNaN(startTime)) {
      return
    }
    const lastDay = end.value.toISOString().slice(0, 10)
    const latestEnd = fromWallClock(`${lastDay} 23:45`, timeZone.value)
    const endTime = Math.min(startTime + 60 * 60 * 1000, latestEnd.getTime())
    if (endTime <= startTime) {
      return
    }
    model.value.end = new Date(endTime).toISOString()
  },
)
const ruleEndAfterStart = (endValue: string | undefined) => {
  if (!endValue || !model.value.start) {
    return true
  }
  if (Date.parse(endValue) > Date.parse(model.value.start)) {
    return true
  }
  return $i18n.t('pages.timetable.dialog.endBeforeStart')
}

const $timetable = useTimetable()
// add
const onSave = async () => {
  const event = await $timetable.apiCreate(model.value)
  if (event) {
    $emit('save', {
      ...model.value,
      kind: 'entry',
      id: event.id,
    })
    resetForm()
    dialogClose()
  }
}

// Edit
watch(
  () => props.data,
  (newModelData) => {
    // a copy, so the typing leaves the entry as it was loaded, which the save sends along
    if (newModelData) {
      model.value = {
        title: newModelData.title,
        details: newModelData.details,
        start: newModelData.start,
        end: newModelData.end,
      }
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const { id, kind: _kind, ...loaded } = data
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
  const refusal = { isChanged: false }
  const success = await $timetable.apiUpdate(
    id,
    { ...model.value, loaded },
    (code) => {
      refusal.isChanged = code === 'timetableEntryChanged'
      // The toast still says why the edit was refused.
      return false
    },
  )

  // An entry that changed meanwhile can't be saved from this form, so the dialog closes and the page reloads the
  // timetable: the next opening starts from the entry as it is now.
  if (refusal.isChanged) {
    $emit('changed')
    resetForm()
    dialogClose()
    return
  }
  if (success) {
    $emit('edit', {
      ...model.value,
      kind: 'entry',
      id,
    })
    resetForm()
    dialogClose()
  }
}
</script>
