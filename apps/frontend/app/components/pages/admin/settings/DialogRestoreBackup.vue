<template>
  <!-- not closable while the server restarts, the page reloads on its own -->
  <VDialog v-model="isOpen" max-width="600px" persistent>
    <VCard data-testid="restore-backup-dialog">
      <template v-if="isRestarting">
        <VCardTitle data-testid="restore-restarting">
          {{ $t('pages.settings.maintenance.restarting') }}
        </VCardTitle>
        <VCardText>
          <p v-if="backupCreatedAt" data-testid="restore-backup-date">
            {{
              $t('pages.settings.maintenance.backupDate', {
                date: $d(new Date(backupCreatedAt), 'dateDayTime'),
              })
            }}
          </p>
          <p>{{ $t('pages.settings.maintenance.restartingHint') }}</p>
          <VProgressLinear indeterminate class="mt-4" />
        </VCardText>
      </template>
      <template v-else>
        <VCardTitle>
          {{ $t('pages.settings.maintenance.restoreTitle') }}
        </VCardTitle>
        <VCardText>
          <VAlert type="warning" class="mb-4">
            {{ $t('pages.settings.maintenance.restoreWarning') }}
          </VAlert>
          <!-- the restore cannot be undone, so the state it replaces is only kept by a backup made before -->
          <p class="mb-4" data-testid="restore-backup-first">
            {{ $t('pages.settings.maintenance.restoreBackupFirst') }}
          </p>
          <VFileInput
            v-model="file"
            :label="$t('pages.settings.maintenance.restoreFile')"
            accept=".gz,.tgz,application/gzip"
            :hint="$t('pages.settings.maintenance.restoreFileHint')"
            persistent-hint
            show-size
            :disabled="isLoading"
            class="mb-2"
            data-testid="restore-file"
          />
          <VTextField
            v-model="typedWord"
            :label="$t('pages.settings.maintenance.restoreConfirmLabel')"
            :hint="
              $t('pages.settings.maintenance.restoreConfirm', {
                word: confirmWord,
              })
            "
            persistent-hint
            :disabled="isLoading"
            autocomplete="off"
            data-testid="restore-confirm"
          />
          <!-- A backup can be gigabytes, and the request offers no progress, so the dialog says what it waits for. -->
          <div v-if="isLoading && chosenFile" class="mt-4">
            <p class="mb-2" data-testid="restore-uploading">
              {{
                $t('pages.settings.maintenance.restoreUploading', {
                  name: chosenFile.name,
                })
              }}
            </p>
            <VProgressLinear indeterminate />
          </div>
        </VCardText>
        <VCardActions>
          <VSpacer />
          <VBtn :disabled="isLoading" @click="close">
            {{ $t('pages.settings.maintenance.restoreCancel') }}
          </VBtn>
          <VBtn
            color="error"
            :loading="isLoading"
            :disabled="!canSubmit"
            data-testid="restore-submit"
            @click="submit"
          >
            {{ $t('pages.settings.maintenance.restoreSubmit') }}
          </VBtn>
        </VCardActions>
      </template>
    </VCard>
  </VDialog>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import useBackup from '~/composables/admin/useBackup'

const isOpen = defineModel<boolean>({ required: true })

const $i18n = useI18n()
const { restoreBackup, isLoading, isRestarting, backupCreatedAt } = useBackup()

const confirmWord = computed(() =>
  $i18n.t('pages.settings.maintenance.restoreConfirmWord'),
)
// VFileInput holds a single file as a File, a list of them when it is multiple, and null once emptied
const file = ref<File | File[] | null>(null)
const typedWord = ref('')

const chosenFile = computed(() => {
  return Array.isArray(file.value) ? (file.value[0] ?? null) : file.value
})
const canSubmit = computed(() => {
  return (
    !isLoading.value &&
    chosenFile.value !== null &&
    // The word is a safeguard, not a password, so its case and stray spaces don't matter.
    typedWord.value.trim().toLocaleUpperCase() ===
      confirmWord.value.toLocaleUpperCase()
  )
})

// A refused file leaves the dialog open, so an earlier file or word never survives a reopening.
watch(isOpen, (open) => {
  if (open) {
    file.value = null
    typedWord.value = ''
  }
})

const close = () => {
  isOpen.value = false
}
const submit = async () => {
  const chosen = chosenFile.value
  if (!canSubmit.value || !chosen) {
    return
  }
  await restoreBackup(chosen)
}
</script>
