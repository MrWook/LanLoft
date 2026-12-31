import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import usePermissions from '~/composables/usePermissions'
import useUsers from '~/composables/pages/admin/useUsers'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import type {
  AttendanceEntry,
  ListAttendancePayloadSchema,
  PendingSignUp,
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

  const isAllowedToApprove = computed(() => {
    return $permissions.checkPermissionByRouteName('usersApprove')
  })

  const entries = ref<AttendanceEntry[]>([])
  const pending = ref<PendingSignUp[]>([])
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
  // Only a load that failed before any list arrived, as a failed reload keeps the list that is shown. Without it the
  // desk would read "0 / 0" as nobody being there.
  const isLoadFailed = ref(false)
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
      pending.value = payload.pending
      isLoaded.value = true
      isLoadFailed.value = false
      return
    }
    if (payload === null && !isLoaded.value) {
      isLoadFailed.value = true
    }
  }

  // During a rush the desk hides who is in already, so the queue's names are the only ones left.
  const isOnlyOpen = ref(false)
  // The attendees checked in at this desk since the search last changed. They stay in the list, dimmed, even when only
  // the open ones are shown: a card that vanished at once would slide the next one under the finger, and a second tap
  // would check in the wrong person. The undo stays at hand too.
  const keptIds = ref(new Set<number>())
  const isKept = (entry: AttendanceEntry) =>
    entry.checkedInAt !== null && keptIds.value.has(entry.id)
  watch([search, isOnlyOpen], () => {
    keptIds.value = new Set()
  })

  // An attendee at the door gives the name they are known by, which may be the nickname.
  const matches = (entry: PendingSignUp, needle: string) =>
    [entry.username, entry.nickname].some(
      (name) => name !== null && normalize(name).includes(needle),
    )

  // By name, so the desk finds an attendee where it expects them. A toggle never moves a card under the finger.
  const byName = (a: PendingSignUp, b: PendingSignUp) =>
    a.username.localeCompare(b.username, undefined, { sensitivity: 'base' })
  const sorted = computed(() => [...entries.value].sort(byName))
  const needle = computed(() => normalize((search.value ?? '').trim()))

  const filtered = computed(() =>
    sorted.value.filter(
      (entry) =>
        (!isOnlyOpen.value ||
          entry.checkedInAt === null ||
          keptIds.value.has(entry.id)) &&
        (!needle.value || matches(entry, needle.value)),
    ),
  )

  // The search finds a sign-up like an attendee, as whoever forgot to wait for the approval stands in the same queue.
  // A sign-up is open in any case, so the "only open" switch keeps it.
  const filteredPending = computed(() =>
    [...pending.value]
      .sort(byName)
      .filter((signUp) => !needle.value || matches(signUp, needle.value)),
  )

  const $users = useUsers()
  // The sign-ups whose approval is on its way, so a second tap sends nothing.
  const approvingIds = ref(new Set<number>())
  const isApproving = (id: number) => approvingIds.value.has(id)
  const approve = async (id: number) => {
    if (approvingIds.value.has(id)) {
      return
    }
    approvingIds.value.add(id)
    try {
      const approved = await $users.approve([id])
      // A failed request leaves the sign-up waiting, its toast says why.
      if (approved === null) {
        return
      }
      if (!approved.includes(id)) {
        // Another desk approved or rejected it first, so only the list tells what it is now.
        await load()
        return
      }
      // The attendee joins the list at once, unpaid and not checked in, so the desk can go on with the switches. The
      // live update of the same request reloads the list.
      const signUp = pending.value.find((entry) => entry.id === id)
      pending.value = pending.value.filter((entry) => entry.id !== id)
      if (signUp) {
        entries.value = [
          ...entries.value,
          {
            ...signUp,
            status: UserStatus.ACTIVE,
            paidAt: null,
            checkedInAt: null,
          },
        ]
      }
    } finally {
      approvingIds.value.delete(id)
    }
  }

  // Only the changed key is sent, so a second desk toggling the other one is not overwritten. It resolves whether the
  // value was saved.
  const update = async (
    id: number,
    toggle: AttendanceToggle,
    value: boolean,
  ): Promise<boolean> => {
    const key = toggleKey(id, toggle)
    if (pendingToggles.value.has(key)) {
      return false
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
        if (toggle === 'checkedIn' && value) {
          keptIds.value = new Set(keptIds.value).add(id)
        }
        return true
      }
      switchVersions.value[key] = getSwitchVersion(id, toggle) + 1
      // The entry may have changed meanwhile, e.g. been blocked, which made the request fail.
      await load()
      return false
    } finally {
      pendingToggles.value.delete(key)
    }
  }

  const setPaid = async (id: number, value: boolean) =>
    await update(id, 'paid', value)

  const setCheckedIn = async (id: number, value: boolean) =>
    await update(id, 'checkedIn', value)

  return {
    isAllowedToList,
    isAllowedToUpdate,
    isAllowedToApprove,
    load,
    entries,
    pending,
    counts,
    isLoaded,
    isLoadFailed,
    isKept,
    getSwitchVersion,
    isPending,
    search,
    isOnlyOpen,
    filtered,
    filteredPending,
    isApproving,
    approve,
    setPaid,
    setCheckedIn,
  }
}
