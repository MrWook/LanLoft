<template>
  <LayoutWidget
    v-if="isAllowedToExport || isAllowedToDelete"
    :title="$t('pages.profile.account.title')"
    :enable-header="true"
    :enable-content="true"
    data-testid="profile-account"
  >
    <template #widget-content>
      <p v-if="isAllowedToExport" class="mb-2">
        {{ $t('pages.profile.account.export.hint') }}
      </p>
      <VBtn
        v-if="isAllowedToExport"
        color="primary"
        :loading="isExporting"
        :disabled="isExporting"
        data-testid="profile-account-export"
        @click="download"
      >
        {{ $t('pages.profile.account.export.button') }}
      </VBtn>
      <p v-if="isAllowedToDelete" class="mt-4 mb-2">
        {{ $t('pages.profile.account.delete.hint') }}
      </p>
      <VBtn
        v-if="isAllowedToDelete"
        color="error"
        data-testid="profile-account-delete"
        @click="isDialogOpen = true"
      >
        {{ $t('pages.profile.account.delete.button') }}
      </VBtn>
      <DialogAccountDelete v-if="isAllowedToDelete" v-model="isDialogOpen" />
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import DialogAccountDelete from '~/components/pages/profile/DialogAccountDelete.vue'
import useAccount from '~/composables/pages/general/useAccount'

const { isAllowedToExport, isAllowedToDelete, exportData } = useAccount()

const isDialogOpen = ref(false)
const isExporting = ref(false)
const download = async () => {
  isExporting.value = true
  try {
    await exportData()
  } finally {
    isExporting.value = false
  }
}
</script>
