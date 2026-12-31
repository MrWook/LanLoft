<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.rules.dialog.header')"
    :edit-title="$t('pages.rules.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.text"
            name="text"
            :label="$t('pages.rules.dialog.text')"
            :counter="RULE_TEXT_MAX_LENGTH"
            :maxlength="RULE_TEXT_MAX_LENGTH"
            autocomplete="new-text"
            :rules="[ruleRequire]"
            type="text"
          />
        </VCol>
        <VCol cols="12">
          <VAutocomplete
            v-model="model.language"
            name="language"
            :label="$t('pages.rules.dialog.language')"
            :rules="[ruleRequire]"
            :items="LANGUAGES"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useRules from '~/composables/pages/general/useRules'
import type { ListRulesEntry } from '@repo/shared/src/api/general/rules/listRules.schema'
import {
  RULE_TEXT_MAX_LENGTH,
  type CreateRuleBodySchema,
} from '@repo/shared/src/api/general/rules/createRule.schema'
import { LANGUAGES, type Language } from '@repo/shared/src/api/language.schema'

const { ruleRequire } = useFormRules()

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: ListRulesEntry
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const isEdit = computed(() => {
  return Boolean(props.data)
})

const dialogClose = () => {
  isDialogOpen.value = false
}

// the language stays empty until one is picked
type RuleForm = Omit<CreateRuleBodySchema, 'language'> & {
  language: Language | null
}

const model = ref<RuleForm>({
  language: null,
  text: '',
})

const resetForm = () => {
  model.value = {
    language: null,
    text: '',
  }
}

// The form requires a language before it saves or edits, so the model holds one by then
const toBody = (): CreateRuleBodySchema | null => {
  const { language } = model.value
  return language === null ? null : { ...model.value, language }
}

const $rules = useRules()
// add
const onSave = async () => {
  const body = toBody()
  if (!body) {
    return
  }
  const response = await $rules.apiCreate(body)
  if (response) {
    $emit('save', {
      ...model.value,
      id: response.id,
    })
    resetForm()
    dialogClose()
  }
}

// Edit
useFillOnOpen(props, async (newModelData) => {
  if (newModelData) {
    const newModel: RuleForm = {
      language: newModelData.language as Language,
      text: newModelData.text,
    }
    model.value = newModel
  } else {
    resetForm()
  }
})

const onEdit = async () => {
  const { data } = props
  const body = toBody()
  if (!data || !body) {
    return
  }
  const success = await $rules.apiUpdate(data.id, body)

  if (success) {
    $emit('edit', {
      ...model.value,
      id: data.id,
    })
    resetForm()
    dialogClose()
  }
}
</script>
