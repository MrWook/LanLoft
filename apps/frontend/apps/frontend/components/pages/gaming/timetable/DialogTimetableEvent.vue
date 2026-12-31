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
          <VTextField
            v-model="model.details"
            name="details"
            :label="$t('pages.timetable.dialog.details')"
            :rules="[ruleRequire]"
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
import useTimetable from '~/composables/pages/gaming/useTimetable'
import { type TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'

const { ruleRequire } = useFormRules()

const { settings } = useSettings()

interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: TimetableEntry
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const start = computed(() => {
  return settings.value.config.lanPartyStart!
})
const end = computed(() => {
  return settings.value.config.lanPartyEnd!
})
const isEdit = computed(() => {
  return Boolean(props.data)
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const model = ref<Omit<TimetableEntry, 'id'>>({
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

const $timetable = useTimetable()
// add
const onSave = async () => {
  const event = await $timetable.apiCreate(model.value)
  if (event) {
    $emit('save', {
      ...model.value,
      id: event.id,
    })
    resetForm()
    dialogClose()
  }
}

// Edit
watch(
  () => props.data!,
  (newModelData: TimetableEntry) => {
    if (newModelData) {
      model.value = newModelData
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  const success = await $timetable.apiUpdate(props.data!.id, model.value)

  if (success) {
    $emit('edit', {
      ...model.value,
      id: props.data!.id,
    })
    resetForm()
    dialogClose()
  }
}
</script>
