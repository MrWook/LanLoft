import type { VersionPayloadSchema } from '@repo/shared/src/api/admin/settings/version.schema'
import usePermissions from '~/composables/usePermissions'
import useApiCall from '~/composables/utils/useApiCall'

// The running version and the newest release, null until the answer arrived or when the request failed
export default function useLanLoftVersion() {
  const version = ref<VersionPayloadSchema | null>(null)

  const { checkPermissionByRouteName } = usePermissions()

  const load = async () => {
    // the backend refuses the request without the permission, and its toast would show on every visit of the page
    if (!checkPermissionByRouteName('settingsVersion')) {
      return
    }
    version.value = await useApiCall<VersionPayloadSchema>(
      '/admin/settings/version',
      { method: 'get' },
    )
  }
  void load()

  return { version }
}
