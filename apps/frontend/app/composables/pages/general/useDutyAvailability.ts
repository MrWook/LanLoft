import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  AllDutyAvailability,
  OwnDutyAvailability,
} from '@repo/shared/src/api/general/duty/dutyAvailability.schema'

export type SaveAvailabilityResult = 'saved' | 'invalid' | 'failed'

export default function useDutyAvailability() {
  const apiBasePath = '/general/duty/availability'
  const $permissions = usePermissions()

  const own = ref<OwnDutyAvailability>({ ranges: [], preferences: '' })
  const all = ref<AllDutyAvailability>([])
  // tells the first load of the own entry from a helper who entered nothing
  const isOwnLoaded = ref(false)
  // tells a load that failed from one that is still pending
  const isOwnFailed = ref(false)

  const loadOwn = async () => {
    isOwnFailed.value = false
    const payload = await useApiCall<OwnDutyAvailability>(apiBasePath, {})
    if (payload) {
      own.value = payload
      isOwnLoaded.value = true
    } else {
      isOwnFailed.value = true
    }
  }

  // A failed reload keeps the list that is shown
  const loadAll = async () => {
    const payload = await useApiCall<AllDutyAvailability>(
      `${apiBasePath}/all`,
      {},
    )
    if (payload) {
      all.value = payload
    }
  }

  // The form shows the server's refusal itself, so the toast would only repeat it.
  const save = async (
    body: OwnDutyAvailability,
  ): Promise<SaveAvailabilityResult> => {
    const refusal = { isInvalid: false }
    const saved = await useApiCall<OwnDutyAvailability>(
      apiBasePath,
      { method: 'put', body },
      undefined,
      (code) => {
        refusal.isInvalid = code === 'dutyAvailabilityInvalid'
        return refusal.isInvalid
      },
    )
    if (!saved) {
      return refusal.isInvalid ? 'invalid' : 'failed'
    }
    own.value = saved
    return 'saved'
  }

  const isAllowedToEdit = computed(() =>
    $permissions.checkPermissionByRouteName('dutyAvailabilityEdit'),
  )

  return {
    own,
    all,
    isOwnLoaded,
    isOwnFailed,
    loadOwn,
    loadAll,
    save,
    isAllowedToEdit,
  }
}
