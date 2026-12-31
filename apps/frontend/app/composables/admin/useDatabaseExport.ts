import useApiCall from '~/composables/utils/useApiCall'
import download from '~/utils/download'

// The SQL dump of the whole database, downloaded as dump.sql
export default function useDatabaseExport() {
  const isLoading = ref(false)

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
    download(file, 'dump.sql')
    return true
  }

  return { exportDatabase, isLoading }
}
