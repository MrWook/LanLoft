import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import usePermissions from '~/composables/usePermissions'
import type {
  AttendanceEntry,
  ListAttendancePayloadSchema,
} from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import type {
  UpdateAttendanceBodySchema,
  UpdateAttendancePayloadSchema,
} from '@repo/shared/src/api/admin/attendance/updateAttendance.schema'

// The accents of a name are no use at the entrance desk, where "Jürgen" is typed as "jurgen".
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export type AttendanceToggle = keyof UpdateAttendanceBodySchema

const toggleKey = (id: number, toggle: AttendanceToggle) => `${id}-${toggle}`

export default function useAttendance() {
  const apiBasePath = '/admin/attendance'
  const $permissions = usePermissions()

  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('attendanceList')
  })

  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('attendanceUpdate')
  })

  const entries = ref<AttendanceEntry[]>([])
  // Counted like the backend counts, so a toggle updates them without loading the list again.
  const counts = computed(() => ({
    active: entries.value.length,
    paid: entries.value.filter(({ paidAt }) => paidAt !== null).length,
    checkedIn: entries.value.filter(({ checkedInAt }) => checkedInAt !== null)
      .length,
  }))
  // Vuetify's clear button sets the field to null.
  const search = ref<string | null>('')
  // It tells the empty list of the first load apart from a list nobody is on.
  const isLoaded = ref(false)
  // The page keys a switch by its version. A failed toggle leaves the list as it was, so the switch the user flipped
  // would stay flipped without a new key. Each switch has its own, so the others keep their state and focus.
  const switchVersions = ref<Record<string, number>>({})
  // The toggles whose request is on its way, so a second tap does not send the same value again.
  const pendingToggles = ref(new Set<string>())

  const getSwitchVersion = (id: number, toggle: AttendanceToggle) =>
    switchVersions.value[toggleKey(id, toggle)] ?? 0

  const isPending = (id: number, toggle: AttendanceToggle) =>
    pendingToggles.value.has(toggleKey(id, toggle))

  const newestRequest = useNewestRequest()
  const load = async () => {
    const payload = await newestRequest(
      async () =>
        await useApiCall<ListAttendancePayloadSchema>(apiBasePath, {}),
    )
    // An answer older than the newest load is dropped, a failed reload keeps the list that is shown.
    if (payload) {
      entries.value = payload.users
      isLoaded.value = true
    }
  }

  const filtered = computed(() => {
    const needle = normalize((search.value ?? '').trim())
    if (!needle) {
      return entries.value
    }
    return entries.value.filter(({ username }) =>
      normalize(username).includes(needle),
    )
  })

  // Only the changed key is sent, so a second desk toggling the other one is not overwritten.
  const update = async (
    id: number,
    toggle: AttendanceToggle,
    value: boolean,
  ) => {
    const key = toggleKey(id, toggle)
    if (pendingToggles.value.has(key)) {
      return
    }
    pendingToggles.value.add(key)
    try {
      const body: UpdateAttendanceBodySchema =
        toggle === 'paid' ? { paid: value } : { checkedIn: value }
      // The message path has no success text: the switch shows the saved state, and a toast per tap would cover the
      // cards during a rush.
      const result = await useApiCall<UpdateAttendancePayloadSchema>(
        `${apiBasePath}/${id}`,
        { method: 'put', body },
        'pages.checkIn',
      )
      if (result) {
        // The answer is the saved entry, which shows at once. The live update of the same request reloads the list on
        // every desk, this one included, so a reload of its own would only load it twice.
        entries.value = entries.value.map((entry) =>
          entry.id === id ? result : entry,
        )
        return
      }
      switchVersions.value[key] = getSwitchVersion(id, toggle) + 1
      // The entry may have changed meanwhile, e.g. been blocked, which made the request fail.
      await load()
    } finally {
      pendingToggles.value.delete(key)
    }
  }

  const setPaid = async (id: number, value: boolean) => {
    await update(id, 'paid', value)
  }

  const setCheckedIn = async (id: number, value: boolean) => {
    await update(id, 'checkedIn', value)
  }

  return {
    isAllowedToList,
    isAllowedToUpdate,
    load,
    entries,
    counts,
    isLoaded,
    getSwitchVersion,
    isPending,
    search,
    filtered,
    setPaid,
    setCheckedIn,
  }
}
