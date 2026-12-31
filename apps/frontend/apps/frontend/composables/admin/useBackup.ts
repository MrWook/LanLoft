import type { RestorePayloadSchema } from '@repo/shared/src/api/admin/settings/restore.schema'
import useApiCall from '~/composables/utils/useApiCall'
import download from '~/utils/download'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'

// The full backup of the database and the uploads, and its restore
export default function useBackup() {
  const isLoading = ref(false)
  // the backend exits after a restore, so the page waits for it and reloads
  const isRestarting = ref(false)
  // the date the restored backup was made, not the date of the restore
  const backupCreatedAt = ref<string | null>(null)

  // false when the download failed, then nothing was saved
  const downloadBackup = async () => {
    isLoading.value = true
    const file = await useApiCall<Blob>('/admin/settings/backup', {
      method: 'get',
      responseType: 'blob',
    })
    isLoading.value = false
    if (!file) {
      return false
    }
    // the same name as the backend's backupFileName: the day and the minute in UTC
    const iso = new Date().toISOString()
    const time = iso.slice(11, 16).replace(':', '')
    download(file, `lanloft-backup-${iso.slice(0, 10)}-${time}.tar.gz`)
    return true
  }

  // false when the backend refused the file, then nothing changed and the page keeps running
  const restoreBackup = async (file: File) => {
    isLoading.value = true
    const body = new FormData()
    body.append('backup', file)
    // a message path without a success text: the page reloads, a toast would vanish with it
    const result = await useApiCall<RestorePayloadSchema>(
      '/admin/settings/restore',
      { method: 'post', body },
      'pages.settings.maintenance.restore',
    )
    if (!result) {
      isLoading.value = false
      return false
    }
    backupCreatedAt.value = result.restoredAt
    isRestarting.value = true
    await reloadWhenServerIsBack()
    return true
  }

  return {
    downloadBackup,
    restoreBackup,
    isLoading,
    isRestarting,
    backupCreatedAt,
  }
}
