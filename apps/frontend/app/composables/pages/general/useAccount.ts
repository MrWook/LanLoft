import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import download from '~/utils/download'
import type { DeleteProfileBodySchema } from '@repo/shared/src/api/profile/deleteProfile.schema'

// The own data as a download, and the deletion of the own account
export default function useAccount() {
  const $permissions = usePermissions()
  const { forgetAccount } = useUser()

  const isAllowedToExport = computed(() => {
    return $permissions.checkPermissionByRouteName('profileExport')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('profileDelete')
  })

  // false when the export failed, then nothing was downloaded
  const exportData = async () => {
    const file = await useApiCall<Blob>(
      '/profile/export',
      { method: 'get', responseType: 'blob' },
      'pages.profile.account.export',
    )
    if (!file) {
      return false
    }
    download(file, 'lanloft-data.json')
    return true
  }

  // false when the server refused, e.g. for a wrong password or a balance left
  const deleteAccount = async (password: string) => {
    const body: DeleteProfileBodySchema = { password }
    const response = await useApiCall(
      '/profile',
      { method: 'delete', body },
      'pages.profile.account.delete',
    )
    if (!response) {
      return false
    }
    // the server cleared the session cookie, so the page has nobody to show to anymore
    await forgetAccount()
    await navigateTo('/')
    return true
  }

  return { isAllowedToExport, isAllowedToDelete, exportData, deleteAccount }
}
