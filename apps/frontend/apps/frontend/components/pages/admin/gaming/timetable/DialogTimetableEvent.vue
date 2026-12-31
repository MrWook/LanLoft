<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.timetable.dialog.header')"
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
import { ruleRequire } from '~/utils/formRules'
import useApiCall from '~/composables/utils/useApiCall'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { ModelEdit } from '~/components/common/form/formTimetable/formTimetable.props'
import type { ApiAddResponse } from '~/types'
import useSettings from '@lan-loft/frontend/apps/frontend/composables/useSettings'

const { settings } = useSettings()

interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: ModelEdit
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

const model = ref<Omit<ModelEdit, 'id'>>({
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

// add
const onSave = async () => {
  const event = await useApiCall<ApiAddResponse>('/gaming/timetable', {
    method: 'post',
    body: model.value,
  })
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
  (newModelData: ModelEdit) => {
    if (newModelData) {
      model.value = newModelData
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  const success = await useApiCall(`/gaming/timetable/${props.data!.id}`, {
    method: 'put',
    body: model.value,
  })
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
