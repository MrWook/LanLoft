<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="title"
    :primary-text="$t('form.save')"
    @save="onSave"
  >
    <template #default>
      <VTextField
        v-model="name"
        name="templateName"
        :label="$t('pages.tournaments.templates.name')"
        :counter="TOURNAMENT_NAME_MAX_LENGTH"
        :maxlength="TOURNAMENT_NAME_MAX_LENGTH"
        :rules="[ruleRequireText]"
        :error-messages="errorMessages"
        @update:model-value="errorMessages = []"
      />
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { TOURNAMENT_NAME_MAX_LENGTH } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// Asks for the name of a template, to save a tournament as one or to rename one. The dialog stays open while the name
// is taken, so the person types another one.
interface Props {
  modelValue: boolean
  title: string
  // what the field starts with
  initialName: string
  // the request; its answer says whether the dialog closes
  submit: (name: string) => Promise<'saved' | 'failed' | 'nameTaken'>
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()

const name = ref(props.initialName)
const errorMessages = ref<string[]>([])

// whatever was left in the field when the dialog closed is not what the next one asks for
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    name.value = props.initialName
    errorMessages.value = []
  }
})

const ruleRequireText = (value: string) => {
  return value.trim() === '' ? $i18n.t('form.validation.required') : true
}

const onSave = async () => {
  const trimmed = name.value.trim()
  if (trimmed === '') {
    return
  }
  errorMessages.value = []
  const result = await props.submit(trimmed)
  if (result === 'nameTaken') {
    errorMessages.value = [$i18n.t('pages.tournaments.templates.nameTaken')]
    return
  }
  if (result === 'saved') {
    $emit('save')
    isDialogOpen.value = false
  }
}
</script>
