<template>
  <VForm
    validate-on="submit"
    data-testid="help-desk-form"
    @submit.prevent="onSubmit"
  >
    <VSelect
      v-model="category"
      :items="categoryItems"
      :label="$t('pages.helpDesk.form.category')"
      name="category"
      data-testid="help-desk-category"
    />
    <VTextarea
      v-model="text"
      :label="$t('pages.helpDesk.form.text')"
      :rules="[ruleFilled]"
      :counter="HELP_DESK_TEXT_MAX_LENGTH"
      :maxlength="HELP_DESK_TEXT_MAX_LENGTH"
      name="text"
      rows="3"
      auto-grow
      data-testid="help-desk-text-input"
    />
    <VBtn
      type="submit"
      color="primary"
      :prepend-icon="mdiSend"
      data-testid="help-desk-submit"
    >
      {{ $t('pages.helpDesk.form.submit') }}
    </VBtn>
  </VForm>
</template>

<script lang="ts" setup>
import { mdiSend } from '@mdi/js'
import type { SubmitEventPromise } from 'vuetify'
import {
  HELP_DESK_TEXT_MAX_LENGTH,
  HelpDeskCategory,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { CreateHelpDeskTicketBodySchema } from '@repo/shared/src/api/general/helpDesk/createHelpDeskTicket.schema'
import { HELP_DESK_CATEGORY_LIST } from '~/utils/helpDeskCategories'

const emit = defineEmits<{
  submit: [body: CreateHelpDeskTicketBodySchema]
}>()

const $i18n = useI18n()

const category = ref<HelpDeskCategory>(HelpDeskCategory.HARDWARE)
const text = ref('')

const categoryItems = computed(() =>
  HELP_DESK_CATEGORY_LIST.map((value) => ({
    value,
    title: $i18n.t(`pages.helpDesk.categories.${value}`),
  })),
)

// the backend refuses a text of whitespace only, so the form says so before it asks
const ruleFilled = (value: string) =>
  value.trim().length > 0 || $i18n.t('pages.helpDesk.form.textRequired')

const onSubmit = async (event: SubmitEventPromise) => {
  // a failed rule shows its message at the field
  const { valid } = await event
  if (!valid) {
    return
  }
  emit('submit', { category: category.value, text: text.value.trim() })
}

// the page clears the form once the ticket was created, a refused one keeps what was typed
const reset = () => {
  text.value = ''
}

defineExpose({ reset })
</script>
