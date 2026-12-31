<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('register.title')"
    :btn-primary-text="$t('register.signUp')"
    @save="save"
  >
    <template #default>
      <VRow>
        <VCol v-if="settings.config.selfRegistrationApproval" cols="12">
          <VAlert type="info" data-testid="register-approval-info">
            {{ $t('register.approvalInfo') }}
          </VAlert>
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.username"
            name="username"
            autocomplete="username"
            :label="$t('login.username')"
            :rules="[ruleRequire]"
            :maxlength="USERNAME_MAX_LENGTH"
          />
        </VCol>
        <VCol cols="12" md="6">
          <VTextField
            v-model="model.password"
            name="password"
            type="password"
            autocomplete="new-password"
            :label="$t('login.password')"
            :rules="[ruleRequire, ruleMinLength(PASSWORD_MIN_LENGTH)]"
            :maxlength="PASSWORD_MAX_LENGTH"
          />
        </VCol>
        <VCol cols="12" md="6">
          <VTextField
            ref="confirmField"
            v-model="model.confirmPassword"
            name="confirmPassword"
            type="password"
            autocomplete="new-password"
            :label="$t('register.confirmPassword')"
            :rules="[ruleRequire, ruleMatchesPassword]"
            :maxlength="PASSWORD_MAX_LENGTH"
          />
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useUser from '~/composables/useUser'
import useSettings from '~/composables/useSettings'

const { ruleMinLength, ruleRequire } = useFormRules()

const isDialogOpen = defineModel<boolean>({ required: true })

const $i18n = useI18n()
const { settings } = useSettings()
const { register } = useUser()

const emptyModel = () => ({
  username: '',
  password: '',
  confirmPassword: '',
})
const model = ref(emptyModel())

// a typo in a password nobody can read would lock the new account out
const ruleMatchesPassword = (value: string) => {
  return value === model.value.password
    ? true
    : $i18n.t('register.passwordMismatch')
}

// A field is validated when its own text changes, so a mismatch shown under the repetition would stay after the
// password is corrected to match it.
const confirmField = useTemplateRef<{ validate: () => Promise<string[]> }>(
  'confirmField',
)
watch(
  () => model.value.password,
  () => {
    if (model.value.confirmPassword) {
      void confirmField.value?.validate()
    }
  },
)

const save = async () => {
  const status = await register(
    { username: model.value.username, password: model.value.password },
    settings.value.config.selfRegistrationApproval,
  )
  if (status === null) {
    return
  }
  model.value = emptyModel()
  isDialogOpen.value = false
  // an active account is logged in already, its profile shows it worked
  if (status === UserStatus.ACTIVE) {
    await navigateTo('/profile')
  }
}
</script>
