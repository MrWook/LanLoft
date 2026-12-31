import type { RestorePayloadSchema } from '@repo/shared/src/api/admin/settings/restore.schema'
import useApiCall from '~/composables/utils/useApiCall'
import downloadUrl from '~/utils/downloadUrl'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'

// The full backup of the database and the uploads, and its restore
export default function useBackup() {
  const isLoading = ref(false)
  // the backend exits after a restore, so the page waits for it and reloads
  const isRestarting = ref(false)
  // the date the restored backup was made, not the date of the restore
  const backupCreatedAt = ref<string | null>(null)

  // A plain link instead of a fetch: a backup holds every upload and can be GBs, which a Blob would keep in the page's
  // memory until the last byte. The session cookie goes along, as the api answers on the same site. A refused
  // download shows as a failed one in the browser's downloads instead of a toast.
  const downloadBackup = () => {
    const { apiUrl } = useRuntimeConfig().public
    downloadUrl(`${apiUrl}/api/admin/settings/backup`)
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
