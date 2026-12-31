<template>
  <div>
    <LayoutWidget
      :title="$t('pages.settings.maintenance.header')"
      :enable-content-actions="canBackup || user.isSuper"
      data-testid="settings-maintenance"
    >
      <template #widget-content>
        <p v-if="version" data-testid="maintenance-version">
          {{
            $t('pages.settings.maintenance.running', {
              version: version.current,
            })
          }}
        </p>
        <div
          v-if="version?.latest && version.isUpdateAvailable"
          class="mt-4"
          data-testid="maintenance-update"
        >
          <p>
            {{
              $t('pages.settings.maintenance.updateAvailable', {
                version: version.latest,
              })
            }}
            <a
              v-if="version.releaseUrl"
              :href="version.releaseUrl"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="maintenance-release-link"
            >
              {{ $t('pages.settings.maintenance.releaseNotes') }}
            </a>
          </p>
          <p class="mt-2">{{ $t('pages.settings.maintenance.updateHint') }}</p>
          <div v-for="command in commands" :key="command.label" class="mt-2">
            <div class="text-caption">{{ command.label }}</div>
            <div class="d-flex align-center">
              <code class="flex-grow-1" :data-testid="command.testId">
                {{ command.text }}
              </code>
              <VBtn
                :icon="mdiContentCopy"
                variant="text"
                size="small"
                :title="$t('pages.settings.maintenance.copy')"
                :aria-label="$t('pages.settings.maintenance.copy')"
                :data-testid="`${command.testId}-copy`"
                @click="copy(command.text)"
              />
            </div>
          </div>
        </div>
        <p v-if="canBackup" class="mt-4">
          {{ $t('pages.settings.maintenance.backupDescription') }}
        </p>
        <p v-if="user.isSuper" class="mt-2">
          {{ $t('pages.settings.maintenance.restoreDescription') }}
        </p>
      </template>
      <template #widget-content-action>
        <VSpacer />
        <VBtn
          v-if="canBackup"
          :prepend-icon="mdiDownload"
          :loading="isLoading"
          data-testid="maintenance-backup"
          @click="downloadBackup"
        >
          {{ $t('pages.settings.maintenance.backup') }}
        </VBtn>
        <VBtn
          v-if="user.isSuper"
          color="error"
          :prepend-icon="mdiBackupRestore"
          data-testid="maintenance-restore"
          @click="isRestoreOpen = true"
        >
          {{ $t('pages.settings.maintenance.restore') }}
        </VBtn>
      </template>
    </LayoutWidget>
    <DialogRestoreBackup v-if="user.isSuper" v-model="isRestoreOpen" />
  </div>
</template>

<script lang="ts" setup>
import { mdiBackupRestore, mdiContentCopy, mdiDownload } from '@mdi/js'
import { useI18n } from 'vue-i18n'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import DialogRestoreBackup from '~/components/pages/admin/settings/DialogRestoreBackup.vue'
import useBackup from '~/composables/admin/useBackup'
import useLanLoftVersion from '~/composables/admin/useLanLoftVersion'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import useToast from '~/composables/utils/useToast'

const $i18n = useI18n()
const toast = useToast()
const { user } = useUser()
const { checkPermissionByRouteName } = usePermissions()
const { version } = useLanLoftVersion()
const { downloadBackup, isLoading } = useBackup()

const canBackup = computed(() => checkPermissionByRouteName('settingsBackup'))
const isRestoreOpen = ref(false)

const commands = computed(() => {
  const latest = version.value?.latest
  if (!latest) {
    return []
  }
  return [
    {
      label: $i18n.t('pages.settings.maintenance.commandUnix'),
      text: `sh setup.sh update ${latest}`,
      testId: 'maintenance-command-unix',
    },
    {
      label: $i18n.t('pages.settings.maintenance.commandWindows'),
      text: `powershell -ExecutionPolicy Bypass -File setup.ps1 update ${latest}`,
      testId: 'maintenance-command-windows',
    },
  ]
})

// Over plain http (the usual LAN) the browser has no clipboard api, the admin then selects the text by hand.
const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.success($i18n.t('pages.settings.maintenance.copied'))
  } catch {
    toast.error($i18n.t('pages.settings.maintenance.copyFailed'))
  }
}
</script>
