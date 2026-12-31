<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.helpDesk.resetPassword.header')"
    :btn-primary-show="false"
    :btn-secondary-text="$t('pages.helpDesk.resetPassword.close')"
    persistent
  >
    <template #default>
      <p class="mb-4">
        {{ $t('pages.helpDesk.resetPassword.text', { name }) }}
      </p>
      <div class="d-flex align-center ga-3 mb-4">
        <code
          class="reset-password__value text-h4"
          data-testid="reset-password-value"
        >
          {{ password }}
        </code>
        <VBtn
          :prepend-icon="mdiContentCopy"
          variant="tonal"
          data-testid="reset-password-copy"
          @click="copy(password)"
        >
          {{ $t('pages.helpDesk.resetPassword.copy') }}
        </VBtn>
      </div>
      <VAlert type="warning" variant="tonal" density="compact">
        {{ $t('pages.helpDesk.resetPassword.once') }}
      </VAlert>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiContentCopy } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useCopy from '~/composables/utils/useCopy'

// The new password is shown only here, the backend does not keep it in the clear, so the dialog can't be dismissed by
// a click beside it.
interface Props {
  password: string
  // the account whose password it is
  name: string
}

defineProps<Props>()
const isDialogOpen = defineModel<boolean>({ required: true })

const { copy } = useCopy()
</script>

<style lang="scss" scoped>
.reset-password__value {
  overflow-wrap: anywhere;
  user-select: all;
}
</style>
