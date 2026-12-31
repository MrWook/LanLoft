<template>
  <!-- One card per task, the restore last as the danger zone, so the loudest action is not next to the backup that
    should come before it. -->
  <div class="d-flex flex-column ga-4" data-testid="settings-maintenance">
    <LayoutWidget
      v-if="version.status !== 'notAllowed'"
      :title="$t('pages.settings.maintenance.versionHeader')"
      data-testid="maintenance-version-card"
    >
      <template #widget-content>
        <VSkeletonLoader
          v-if="version.status === 'loading'"
          type="text, text"
          data-testid="maintenance-version-loading"
        />
        <div
          v-else-if="version.status === 'error'"
          class="d-flex align-center flex-wrap ga-2"
          data-testid="maintenance-version-failed"
        >
          <span>{{ $t('pages.settings.maintenance.versionFailed') }}</span>
          <VBtn
            variant="tonal"
            :loading="isRetrying"
            data-testid="maintenance-version-retry"
            @click="retry"
          >
            {{ $t('fetch.retry') }}
          </VBtn>
        </div>
        <template v-else>
          <p data-testid="maintenance-version">
            {{
              $t('pages.settings.maintenance.installed', {
                version: version.payload.current,
              })
            }}
          </p>
          <VAlert
            v-if="updateState.state === 'available'"
            type="info"
            variant="tonal"
            class="mt-4"
            data-testid="maintenance-update"
          >
            <p>
              {{
                $t('pages.settings.maintenance.updateAvailable', {
                  version: updateState.latest,
                })
              }}
              <a
                v-if="version.payload.releaseUrl"
                :href="version.payload.releaseUrl"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="maintenance-release-link"
              >
                {{ $t('pages.settings.maintenance.releaseNotes') }}
                <VIcon :icon="mdiOpenInNew" size="x-small" aria-hidden="true" />
                <span class="d-sr-only">
                  {{ $t('pages.settings.maintenance.opensInNewTab') }}
                </span>
              </a>
            </p>
            <p class="mt-2">
              {{ $t('pages.settings.maintenance.updateHint') }}
            </p>
            <div v-for="command in commands" :key="command.label" class="mt-2">
              <div class="text-caption">{{ command.label }}</div>
              <div class="d-flex align-center">
                <!-- one click selects the whole command, for copying it by hand where the copy is refused -->
                <code
                  class="maintenance-command flex-grow-1"
                  :data-testid="command.testId"
                >
                  {{ command.text }}
                </code>
                <VBtn
                  :icon="mdiContentCopy"
                  variant="text"
                  size="small"
                  :title="
                    $t('pages.settings.maintenance.copy', {
                      system: command.label,
                    })
                  "
                  :aria-label="
                    $t('pages.settings.maintenance.copy', {
                      system: command.label,
                    })
                  "
                  :data-testid="`${command.testId}-copy`"
                  @click="copy(command.text)"
                />
              </div>
            </div>
          </VAlert>
          <!-- without internet, usual on a LAN, the newest release is unknown, which is not the same as up to date -->
          <VAlert
            v-else-if="updateState.state === 'unknown'"
            type="warning"
            variant="tonal"
            class="mt-4"
            data-testid="maintenance-update-unknown"
          >
            {{ $t('pages.settings.maintenance.updateUnknown') }}
          </VAlert>
          <p
            v-else
            class="mt-2 text-success"
            data-testid="maintenance-up-to-date"
          >
            {{ $t('pages.settings.maintenance.upToDate') }}
          </p>
        </template>
      </template>
    </LayoutWidget>
    <LayoutWidget
      v-if="canBackup || canExportDatabase"
      :title="$t('pages.settings.maintenance.backupHeader')"
      data-testid="maintenance-backup-card"
    >
      <template #widget-content>
        <template v-if="canBackup">
          <p>{{ $t('pages.settings.maintenance.backupDescription') }}</p>
          <VBtn
            class="mt-2"
            color="primary"
            variant="flat"
            :prepend-icon="mdiDownload"
            data-testid="maintenance-backup"
            @click="downloadBackup"
          >
            {{ $t('pages.settings.maintenance.backup') }}
          </VBtn>
        </template>
        <!-- the SQL file is no backup LanLoft can restore, so it is the quieter action below the backup -->
        <template v-if="canExportDatabase">
          <p :class="{ 'mt-6': canBackup }">
            {{ $t('pages.settings.maintenance.exportDatabaseDescription') }}
          </p>
          <VBtn
            class="mt-2"
            variant="text"
            :prepend-icon="mdiDatabaseExport"
            :loading="isExportLoading"
            data-testid="maintenance-export-database"
            @click="exportDatabase"
          >
            {{ $t('pages.settings.maintenance.exportDatabase') }}
          </VBtn>
        </template>
      </template>
    </LayoutWidget>
    <LayoutWidget
      v-if="user.isSuper"
      :title="$t('pages.settings.maintenance.restoreHeader')"
      data-testid="maintenance-restore-card"
    >
      <template #widget-content>
        <p>{{ $t('pages.settings.maintenance.restoreDescription') }}</p>
        <VBtn
          class="mt-2"
          color="error"
          variant="outlined"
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
import {
  mdiBackupRestore,
  mdiContentCopy,
  mdiDatabaseExport,
  mdiDownload,
  mdiOpenInNew,
} from '@mdi/js'
import { useI18n } from 'vue-i18n'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import DialogRestoreBackup from '~/components/pages/admin/settings/DialogRestoreBackup.vue'
import useBackup from '~/composables/admin/useBackup'
import useDatabaseExport from '~/composables/admin/useDatabaseExport'
import type { LanLoftVersionState } from '~/composables/admin/useLanLoftVersion'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import useCopy from '~/composables/utils/useCopy'

// the page loads the version once, the general tab shows its notice from the same answer
const props = defineProps<{
  version: LanLoftVersionState
  reloadVersion: () => Promise<void>
}>()

const $i18n = useI18n()
const { copy } = useCopy()
const { user } = useUser()
const { checkPermissionByRouteName } = usePermissions()
const { downloadBackup } = useBackup()
const { exportDatabase, isLoading: isExportLoading } = useDatabaseExport()

const canBackup = computed(() => checkPermissionByRouteName('settingsBackup'))
// The export route needs a permission of its own, which the settings don't bring along.
const canExportDatabase = computed(() =>
  checkPermissionByRouteName('settingsExportDatabase'),
)
const isRestoreOpen = ref(false)

const isRetrying = ref(false)
const retry = async () => {
  if (isRetrying.value) {
    return
  }
  isRetrying.value = true
  try {
    await props.reloadVersion()
  } finally {
    isRetrying.value = false
  }
}

// The backend answers latest as null when it could not ask for the newest release.
const updateState = computed(
  ():
    | { state: 'none' }
    | { state: 'unknown' }
    | { state: 'upToDate' }
    | { state: 'available'; latest: string } => {
    if (props.version.status !== 'ok') {
      return { state: 'none' }
    }
    const { latest, isUpdateAvailable } = props.version.payload
    if (latest === null) {
      return { state: 'unknown' }
    }
    return isUpdateAvailable
      ? { state: 'available', latest }
      : { state: 'upToDate' }
  },
)

const commands = computed(() => {
  if (updateState.value.state !== 'available') {
    return []
  }
  const { latest } = updateState.value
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
</script>

<style scoped>
.maintenance-command {
  user-select: all;
}
</style>
