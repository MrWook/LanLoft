<template>
  <VDialog v-model="isOpen" max-width="600px" persistent>
    <VCard data-testid="account-delete-dialog">
      <VCardTitle>{{ $t('pages.profile.account.dialog.title') }}</VCardTitle>

      <VCardText>
        <VAlert type="warning" class="mb-4">
          {{ $t('pages.profile.account.dialog.warning') }}
        </VAlert>
        <p class="font-weight-bold">
          {{ $t('pages.profile.account.dialog.deleted') }}
        </p>
        <ul class="ml-4 mb-4">
          <li v-for="item in deletedItems" :key="item">
            {{ $t(`pages.profile.account.dialog.items.${item}`) }}
          </li>
        </ul>
        <p class="font-weight-bold">
          {{ $t('pages.profile.account.dialog.kept') }}
        </p>
        <ul class="ml-4 mb-4">
          <li v-for="item in keptItems" :key="item">
            {{ $t(`pages.profile.account.dialog.items.${item}`) }}
          </li>
        </ul>
        <VTextField
          v-model="password"
          name="password"
          type="password"
          autocomplete="current-password"
          :label="$t('pages.profile.account.dialog.password')"
          :maxlength="PASSWORD_MAX_LENGTH"
        />
      </VCardText>

      <VCardActions>
        <VSpacer />
        <VBtn variant="outlined" :disabled="isLoading" @click="close">
          {{ $t('form.cancel') }}
        </VBtn>
        <VBtn
          color="error"
          :loading="isLoading"
          :disabled="!canSubmit"
          @click="submit"
        >
          {{ $t('pages.profile.account.dialog.submit') }}
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<script lang="ts" setup>
import useAccount from '~/composables/pages/general/useAccount'
import { PASSWORD_MAX_LENGTH } from '@repo/shared/src/api/admin/users/createUser.schema'

const deletedItems = [
  'profile',
  'posts',
  'gameSearches',
  'teams',
  'seat',
  'votes',
  'tickets',
  'foodRunShares',
  'reminders',
  'card',
  'notificationSettings',
  'chat',
] as const
const keptItems = [
  'orders',
  'transactions',
  'dutyShifts',
  'foodRuns',
  'auditLog',
  'feedback',
] as const

const isOpen = defineModel<boolean>()
const { deleteAccount } = useAccount()

const password = ref('')
const isLoading = ref(false)
const canSubmit = computed(() => {
  return !isLoading.value && password.value !== ''
})

// a password left in the field would be there for the next opening
watch(isOpen, (open) => {
  if (!open) {
    password.value = ''
  }
})

const close = () => {
  isOpen.value = false
}

const submit = async () => {
  if (!canSubmit.value) {
    return
  }
  isLoading.value = true
  try {
    const isDeleted = await deleteAccount(password.value)
    if (!isDeleted) {
      return
    }
    close()
  } finally {
    isLoading.value = false
  }
}
</script>
