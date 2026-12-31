<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('forgotPassword.title')"
    :btn-primary-text="$t('forgotPassword.send')"
    :btn-primary-show="!isSent"
    :btn-secondary-text="isSent ? $t('forgotPassword.close') : undefined"
    :is-loading="isLoading"
    @save="save"
  >
    <template #default>
      <!-- The same text for every name, so the dialog does not tell whether an account exists. -->
      <VAlert v-if="isSent" type="success" data-testid="forgot-password-sent">
        {{ $t('forgotPassword.sent') }}
      </VAlert>
      <VRow v-else>
        <VCol cols="12">
          <p>{{ $t('forgotPassword.info') }}</p>
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            autocomplete="username"
            :label="$t('forgotPassword.name')"
            :rules="[ruleRequire]"
            :maxlength="FORGOT_PASSWORD_NAME_MAX_LENGTH"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.where"
            name="where"
            :label="$t('forgotPassword.where')"
            :hint="$t('forgotPassword.whereHint')"
            persistent-hint
            :maxlength="HELP_DESK_TEXT_MAX_LENGTH"
          />
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import {
  FORGOT_PASSWORD_NAME_MAX_LENGTH,
  type ForgotPasswordBody,
} from '@repo/shared/src/api/authenticate/forgotPassword.schema'
import { HELP_DESK_TEXT_MAX_LENGTH } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useApiCall from '~/composables/utils/useApiCall'

const { ruleRequire } = useFormRules()

const isDialogOpen = defineModel<boolean>({ required: true })

const emptyModel = (): ForgotPasswordBody => ({ name: '', where: '' })
const model = ref(emptyModel())
const isSent = ref(false)
const isLoading = ref(false)

// The next visit starts with an empty form, not with the confirmation of the last one.
watch(isDialogOpen, (isOpen) => {
  if (!isOpen) {
    isSent.value = false
    model.value = emptyModel()
  }
})

const save = async () => {
  // A second click while the request runs would file the request twice.
  if (isLoading.value) {
    return
  }
  isLoading.value = true
  try {
    const result = await useApiCall(
      '/authenticate/forgot-password',
      { method: 'post', body: model.value },
      'forgotPassword',
    )
    isSent.value = result !== null
  } finally {
    isLoading.value = false
  }
}
</script>
