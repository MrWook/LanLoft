<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('login.title')"
    :btn-primary-text="$t('form.submit')"
    @save="save"
  >
    <template #activator="props">
      <!-- a quiet icon like logout: only the orga and its helpers have accounts, visitors need none -->
      <VBtn
        v-if="showLoginBtn"
        v-bind="props"
        icon
        :aria-label="$t('login.login')"
        data-testid="login-button"
      >
        <VIcon :icon="mdiLogin" />
        <VTooltip activator="parent" location="bottom">
          {{ $t('login.hint') }}
        </VTooltip>
      </VBtn>
    </template>
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.username"
            name="username"
            :label="$t('login.username')"
            :rules="[ruleRequire]"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.password"
            name="feedback"
            type="password"
            :label="$t('login.password')"
            :rules="[ruleRequire]"
          />
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiLogin } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import { ruleRequire } from '~/utils/formRules'
import useUser from '~/composables/useUser'

const isDialogOpen = ref(false)
const dialogClose = () => {
  isDialogOpen.value = false
}

const model = ref({
  username: '',
  password: '',
})

const resetForm = () => {
  model.value = {
    username: '',
    password: '',
  }
}

const { user, login } = useUser()

const showLoginBtn = computed(() => {
  return !user.value.isLoggedIn
})
const save = async () => {
  const success = await login(model.value)
  if (success) {
    resetForm()
    dialogClose()
    // the backend refuses everything else until the password is changed
    if (user.value.mustChangePassword) {
      await navigateTo('/profile')
    }
  }
}
</script>
