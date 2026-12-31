import type { Ref } from 'vue'
import type { VersionPayloadSchema } from '@repo/shared/src/api/admin/settings/version.schema'
import usePermissions from '~/composables/usePermissions'
import useApiCall from '~/composables/utils/useApiCall'

// What the maintenance card knows of the version. `notAllowed` stands for a group without the permission, which never
// gets an answer, so the card shows no skeleton that would never end.
export type LanLoftVersionState =
  | { status: 'notAllowed' }
  | { status: 'loading' }
  | { status: 'ok'; payload: VersionPayloadSchema }
  | { status: 'error' }

// The running version and the newest release
export default function useLanLoftVersion(): {
  version: Readonly<Ref<LanLoftVersionState>>
  load: () => Promise<void>
} {
  const { checkPermissionByRouteName } = usePermissions()
  // the backend refuses the request without the permission, and its toast would show on every visit of the page
  const isAllowed = checkPermissionByRouteName('settingsVersion')
  const version = shallowRef<LanLoftVersionState>(
    isAllowed ? { status: 'loading' } : { status: 'notAllowed' },
  )

  const load = async () => {
    if (!isAllowed) {
      return
    }
    // A retry keeps the failed state until the answer arrives, so its button stays where it is, with the focus on it,
    // as the retry of LoadFailed does.
    if (version.value.status !== 'error') {
      version.value = { status: 'loading' }
    }
    const payload = await useApiCall<VersionPayloadSchema>(
      '/admin/settings/version',
      { method: 'get' },
    )
    version.value = payload ? { status: 'ok', payload } : { status: 'error' }
  }
  void load()

  return { version, load }
}
