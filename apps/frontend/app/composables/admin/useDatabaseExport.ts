import { format } from 'date-fns'
import useApiCall from '~/composables/utils/useApiCall'
import useTimeZone from '~/composables/useTimeZone'
import download from '~/utils/download'

// The SQL dump of the whole database, downloaded as lanloft-<day>.sql. It holds no uploads and can't be restored by
// LanLoft, unlike the backup of the maintenance tab.
export default function useDatabaseExport() {
  const isLoading = ref(false)
  const { inTimeZone } = useTimeZone()

  // false when the export failed, then nothing was downloaded
  const exportDatabase = async () => {
    isLoading.value = true
    const file = await useApiCall<Blob>('/admin/settings/export-database', {
      method: 'get',
      responseType: 'blob',
    })
    isLoading.value = false
    if (!file) {
      return false
    }
    // the day of the party's zone, so dumps of several days sort and don't overwrite each other in the downloads
    const day = format(new Date(), 'yyyy-MM-dd', { in: inTimeZone.value })
    download(file, `lanloft-${day}.sql`)
    return true
  }

  return { exportDatabase, isLoading }
}
