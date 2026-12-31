import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  AttendanceEntry,
  ListAttendancePayloadSchema,
} from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import type {
  UpdateAttendanceBodySchema,
  UpdateAttendancePayloadSchema,
} from '@repo/shared/src/api/admin/attendance/updateAttendance.schema'

// the accents of a name are no use at the entrance desk, where "Jürgen" is typed as "jurgen"
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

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
  const counts = ref({ active: 0, paid: 0, checkedIn: 0 })
  // Vuetify's clear button sets the field to null.
  const search = ref<string | null>('')
  // tells the empty list of the first load from a list nobody is on
  const isLoaded = ref(false)
  // The page keys its switches by it. A failed toggle leaves the list as it was, so the reload changes nothing and the
  // switch the user flipped would stay flipped without it.
  const switchVersion = ref(0)

  const load = async () => {
    const payload = await useApiCall<ListAttendancePayloadSchema>(
      apiBasePath,
      {},
    )
    // a failed reload keeps the list that is shown
    if (payload) {
      entries.value = payload.users
      counts.value = payload.counts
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

  // only the changed key is sent, so a second desk toggling the other one is not overwritten
  const update = async (id: number, body: UpdateAttendanceBodySchema) => {
    const result = await useApiCall<UpdateAttendancePayloadSchema>(
      `${apiBasePath}/${id}`,
      { method: 'put', body },
      'pages.checkIn',
    )
    if (!result) {
      switchVersion.value += 1
    }
    // the counts change with every toggle, so the whole list is loaded again
    await load()
  }

  const setPaid = async (id: number, value: boolean) => {
    await update(id, { paid: value })
  }

  const setCheckedIn = async (id: number, value: boolean) => {
    await update(id, { checkedIn: value })
  }

  return {
    isAllowedToList,
    isAllowedToUpdate,
    load,
    entries,
    counts,
    isLoaded,
    switchVersion,
    search,
    filtered,
    setPaid,
    setCheckedIn,
  }
}
