<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('register.title')"
    :btn-primary-text="$t('register.signUp')"
    :btn-primary-show="!isConfirmed"
    :btn-secondary-text="isConfirmed ? $t('register.close') : undefined"
    :is-loading="isSaving"
    @save="save"
  >
    <template #default>
      <VAlert
        v-if="isConfirmed"
        type="success"
        data-testid="register-must-haves"
      >
        <p>{{ $t('register.mustHaves') }}</p>
        <ul class="ps-4">
          <li v-for="download in mustHaves" :key="download.id">
            <NuxtLink to="/general/downloads" @click="isDialogOpen = false">
              {{ download.name }}
            </NuxtLink>
          </li>
        </ul>
      </VAlert>
      <VRow v-else>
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
            :rules="[ruleFilled, ruleUsername]"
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
import useDownloads from '~/composables/pages/general/useDownloads'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'

const { ruleFilled, ruleMinLength, ruleRequire, ruleUsername } = useFormRules()

const isDialogOpen = defineModel<boolean>({ required: true })

const $i18n = useI18n()
const { settings } = useSettings()
const { register } = useUser()
const { apiMustHaves } = useDownloads()

// The downloads a new user should fetch, shown instead of the form once the sign-up succeeded.
const mustHaves = ref<readonly ListDownloadsEntry[]>([])
const isConfirmed = computed(() => mustHaves.value.length > 0)

watch(isDialogOpen, (isOpen) => {
  if (!isOpen) {
    mustHaves.value = []
  }
})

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

const signUp = async () => {
  const status = await register(
    { username: model.value.username, password: model.value.password },
    settings.value.config.selfRegistrationApproval,
  )
  if (status === null) {
    return
  }
  model.value = emptyModel()
  mustHaves.value = await apiMustHaves()
  // Without must-haves there is nothing to read, so the dialog closes as before.
  if (!isConfirmed.value) {
    isDialogOpen.value = false
  }
  // an active account is logged in already, its profile shows it worked
  if (status === UserStatus.ACTIVE) {
    await navigateTo('/profile')
  }
}

// A second click while the sign-up runs would be refused as a taken name, whose toast reads as if the sign-up failed
const isSaving = ref(false)

const save = async () => {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  try {
    await signUp()
  } finally {
    isSaving.value = false
  }
}
</script>
