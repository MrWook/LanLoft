<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('login.title')"
    :btn-primary-text="$t('form.submit')"
    :is-loading="isSaving"
    @save="save"
  >
    <template #activator="props">
      <!-- a quiet icon like logout: visitors need no account, only the orga, its helpers and who signs up have one -->
      <VBtn
        v-if="showLoginBtn"
        v-bind="props"
        icon
        :aria-label="$t('login.login')"
        data-testid="login-button"
      >
        <VIcon :icon="mdiLogin" />
        <VTooltip activator="parent" location="bottom">
          {{ $t(isSignUpAllowed ? 'login.hintSignUp' : 'login.hint') }}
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
        <VCol
          v-if="isForgotPasswordShown"
          cols="12"
          class="d-flex align-center"
        >
          <VBtn
            variant="text"
            color="primary"
            data-testid="forgot-password-link"
            @click="openForgotPassword"
          >
            {{ $t('forgotPassword.link') }}
          </VBtn>
        </VCol>
        <VCol v-if="isSignUpAllowed" cols="12" class="d-flex align-center">
          {{ $t('register.noAccount') }}
          <VBtn
            variant="text"
            color="primary"
            data-testid="register-link"
            @click="openRegister"
          >
            {{ $t('register.signUp') }}
          </VBtn>
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
  <DialogRegister v-if="isSignUpAllowed" v-model="isRegisterOpen" />
  <DialogForgotPassword
    v-if="isForgotPasswordShown"
    v-model="isForgotPasswordOpen"
  />
</template>

<script lang="ts" setup>
import { mdiLogin } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import DialogForgotPassword from '~/components/dialogs/DialogForgotPassword.vue'
import DialogRegister from '~/components/dialogs/DialogRegister.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useUser from '~/composables/useUser'
import useSettings from '~/composables/useSettings'
import useLoginDialog from '~/composables/useLoginDialog'

const { ruleRequire } = useFormRules()

const { isLoginOpen: isDialogOpen } = useLoginDialog()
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

const { settings, menu, isPageActive } = useSettings()
const isSignUpAllowed = computed(() => settings.value.config.selfRegistration)
const isRegisterOpen = ref(false)
// the sign-up is reached from the login, as both serve a visitor without a session
const openRegister = () => {
  dialogClose()
  isRegisterOpen.value = true
}

// The request lands in the help desk, so without its page there is nobody to answer it.
const isForgotPasswordShown = computed(() =>
  isPageActive('/general/help-desk', menu.value),
)
const isForgotPasswordOpen = ref(false)
const openForgotPassword = () => {
  dialogClose()
  isForgotPasswordOpen.value = true
}

// The QR code of the big screen leads to /?signUp=1 while signing up is open. The query is dropped either way, so a
// reload or a shared link doesn't open the dialog again, and it opens nothing once signing up is closed or the
// visitor is logged in.
const route = useRoute()
const openSignUpOfQuery = () => {
  if (!('signUp' in route.query)) {
    return
  }
  if (isSignUpAllowed.value && !user.value.isLoggedIn) {
    isRegisterOpen.value = true
  }
  const query = Object.fromEntries(
    Object.entries(route.query).filter(([key]) => key !== 'signUp'),
  )
  void navigateTo({ query }, { replace: true })
}
// in the browser only, the server has no dialog to open
onMounted(openSignUpOfQuery)
watch(() => route.query.signUp, openSignUpOfQuery)

const logIn = async () => {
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

// A second click while the login runs would log in twice, so it waits for the first
const isSaving = ref(false)

const save = async () => {
  if (isSaving.value) {
    return
  }
  isSaving.value = true
  try {
    await logIn()
  } finally {
    isSaving.value = false
  }
}
</script>
