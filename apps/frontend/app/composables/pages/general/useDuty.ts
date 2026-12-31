import { format } from 'date-fns'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import useTimeZone from '~/composables/useTimeZone'
import type { CreateDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/createDutyShift.schema'
import type {
  CreateDutySeriesBodySchema,
  DeleteDutySeriesPayloadSchema,
} from '@repo/shared/src/api/general/duty/dutySeries.schema'
import type { NowDutyPayloadSchema } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import type {
  DutyUserEntry,
  DutyUsersPayloadSchema,
} from '@repo/shared/src/api/general/duty/dutyUsers.schema'
import type { EditDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/editDutyShift.schema'
import type {
  DutyShiftEntry,
  ListDutyPayloadSchema,
} from '@repo/shared/src/api/general/duty/listDuty.schema'

export default function useDuty() {
  const apiBasePath = '/general/duty'
  const $permissions = usePermissions()
  const { inTimeZone } = useTimeZone()

  const apiList = async () => {
    return await useApiCall<ListDutyPayloadSchema>(apiBasePath, {})
  }

  // the route of the big screen, it is public and shows no note
  const apiNow = async () => {
    return await useApiCall<NowDutyPayloadSchema>(`${apiBasePath}/now`, {})
  }

  // The people a shift can go to. The route sits behind dutyCreate, so a planner who is no admin reads the names
  // without the user admin list. A route takes one permission only, so a group that may edit but not add would be
  // refused: it gets no call and its picker keeps the assigned person and "unassigned". A failed load leaves the picker
  // with "unassigned" only.
  const apiUsers = async (): Promise<DutyUserEntry[]> => {
    if (!isAllowedToAdd.value) {
      return []
    }
    const payload = await useApiCall<DutyUsersPayloadSchema>(
      `${apiBasePath}/users`,
      {},
    )
    return payload?.users ?? []
  }

  const shifts = ref<DutyShiftEntry[]>([])
  // tells the empty list of the first load from a rota nobody planned
  const isLoaded = ref(false)

  // The last answer, undefined while the first load is on its way, so a first load that failed says so instead of
  // showing an empty list.
  const lastAnswer = shallowRef<ListDutyPayloadSchema | null>()
  const isLoadFailed = useLoadFailed(lastAnswer)

  const newestRequest = useNewestRequest()
  const load = async () => {
    const payload = await newestRequest(apiList)
    if (payload !== undefined) {
      lastAnswer.value = payload
    }
    // An answer older than the newest load is dropped, a failed reload keeps the list that is shown.
    if (payload) {
      shifts.value = payload.shifts
      isLoaded.value = true
    }
  }

  // A shift over midnight stays with the day it starts, and the day is the one of the party, not of the device. The
  // backend sorts by the start, so the days and the shifts of a day come in order.
  const shiftsByDay = computed(() => {
    const days: { day: string; shifts: DutyShiftEntry[] }[] = []
    for (const shift of shifts.value) {
      const day = format(new Date(shift.start), 'yyyy-MM-dd', {
        in: inTimeZone.value,
      })
      const last = days.at(-1)
      if (last?.day === day) {
        last.shifts.push(shift)
      } else {
        days.push({ day, shifts: [shift] })
      }
    }
    return days
  })

  const changeAndReload = async (request: Promise<unknown>) => {
    const result = await request
    if (!result) {
      return false
    }
    await load()
    return true
  }

  const create = async (body: CreateDutyShiftBodySchema) => {
    return await changeAndReload(
      useApiCall(apiBasePath, { method: 'post', body }),
    )
  }

  const createSeries = async (body: CreateDutySeriesBodySchema) => {
    return await changeAndReload(
      useApiCall(`${apiBasePath}/series`, { method: 'post', body }),
    )
  }

  // The first call asks without confirmHeld and gets the held shifts back when there are any; a message path without a
  // success text keeps the call from toasting, as the page shows the counts itself.
  const removeSeries = async (id: number, confirmHeld: boolean) => {
    const result = await useApiCall<DeleteDutySeriesPayloadSchema>(
      `${apiBasePath}/series/${id}`,
      { method: 'delete', query: confirmHeld ? { confirmHeld: true } : {} },
      'pages.duty.toast.seriesRemove',
    )
    if (result?.status === 'deleted') {
      await load()
    }
    return result
  }

  // An edit refused because the shift changed hands since the dialog opened (a take came first) reloads the list as
  // well, so the dialog can close and the next edit starts from the current holder.
  const update = async (
    id: number,
    body: EditDutyShiftBodySchema,
  ): Promise<'saved' | 'failed' | 'holderChanged'> => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isHolderChanged: false }
    const result = await useApiCall(
      `${apiBasePath}/${id}`,
      { method: 'put', body },
      undefined,
      (code) => {
        refusal.isHolderChanged = code === 'dutyShiftHolderChanged'
        return false
      },
    )
    if (!result && !refusal.isHolderChanged) {
      return 'failed'
    }
    await load()
    return result ? 'saved' : 'holderChanged'
  }

  const remove = async (id: number) => {
    return await changeAndReload(
      useApiCall(`${apiBasePath}/${id}`, { method: 'delete' }),
    )
  }

  // The shifts whose swap request is running, so a double click sends one request and the buttons can show it.
  const swappingIds = ref<number[]>([])
  const isSwapping = (id: number) => swappingIds.value.includes(id)

  // A refused swap (taken meanwhile, started) leaves the list stale, so it reloads whatever the answer was.
  const swapAndReload = async (
    shift: DutyShiftEntry,
    method: 'post' | 'delete',
    path: 'offer' | 'take',
  ) => {
    if (isSwapping(shift.id)) {
      return false
    }
    swappingIds.value.push(shift.id)
    try {
      const result = await useApiCall(
        `${apiBasePath}/${shift.id}/${path}`,
        { method },
        `pages.duty.toast.${method === 'delete' ? 'withdraw' : path}`,
      )
      await load()
      return Boolean(result)
    } finally {
      swappingIds.value = swappingIds.value.filter((id) => id !== shift.id)
    }
  }

  const offer = async (shift: DutyShiftEntry) =>
    await swapAndReload(shift, 'post', 'offer')
  const withdraw = async (shift: DutyShiftEntry) =>
    await swapAndReload(shift, 'delete', 'offer')
  const take = async (shift: DutyShiftEntry) =>
    await swapAndReload(shift, 'post', 'take')

  const isAllowedToOffer = computed(() =>
    $permissions.checkPermissionByRouteName('dutyOffer'),
  )
  const isAllowedToWithdraw = computed(() =>
    $permissions.checkPermissionByRouteName('dutyWithdraw'),
  )
  const isAllowedToTake = computed(() =>
    $permissions.checkPermissionByRouteName('dutyTake'),
  )
  const isAllowedToAdd = computed(() =>
    $permissions.checkPermissionByRouteName('dutyCreate'),
  )
  const isAllowedToUpdate = computed(() =>
    $permissions.checkPermissionByRouteName('dutyEdit'),
  )
  const isAllowedToDelete = computed(() =>
    $permissions.checkPermissionByRouteName('dutyDelete'),
  )
  const isAllowedToCreateSeries = computed(() =>
    $permissions.checkPermissionByRouteName('dutySeriesCreate'),
  )
  const isAllowedToRemoveSeries = computed(() =>
    $permissions.checkPermissionByRouteName('dutySeriesRemove'),
  )

  return {
    apiList,
    apiNow,
    apiUsers,
    load,
    isLoaded,
    isLoadFailed,
    shifts,
    shiftsByDay,
    create,
    update,
    remove,
    createSeries,
    removeSeries,
    isSwapping,
    offer,
    withdraw,
    take,
    isAllowedToOffer,
    isAllowedToWithdraw,
    isAllowedToTake,
    isAllowedToAdd,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToCreateSeries,
    isAllowedToRemoveSeries,
  }
}
