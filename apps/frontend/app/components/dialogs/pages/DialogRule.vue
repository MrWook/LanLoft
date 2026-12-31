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

// The page lists the rules of the party's language only, so the form has no language: a rule in another one would
// never show.
type RuleForm = Omit<CreateRuleBodySchema, 'language'>

const model = ref<RuleForm>({
  text: '',
})

const resetForm = () => {
  model.value = {
    text: '',
  }
}

const $rules = useRules()
const toBody = (): CreateRuleBodySchema => {
  return { ...model.value, language: $rules.language.value }
}

// add
const onSave = async () => {
  const body = toBody()
  const response = await $rules.apiCreate(body)
  if (response) {
    $emit('save', {
      ...body,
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
      text: newModelData.text,
    }
    model.value = newModel
  } else {
    resetForm()
  }
})

const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const body = toBody()
  const success = await $rules.apiUpdate(data.id, body)

  if (success) {
    $emit('edit', {
      ...body,
      id: data.id,
    })
    resetForm()
    dialogClose()
  }
}
</script>
