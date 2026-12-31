import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import usePermissions from '~/composables/usePermissions'
import type { CreateFoodRunBody } from '@repo/shared/src/api/general/foodRuns/createFoodRun.schema'
import type { EditFoodRunBody } from '@repo/shared/src/api/general/foodRuns/editFoodRun.schema'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { LinesFoodRunBody } from '@repo/shared/src/api/general/foodRuns/linesFoodRun.schema'
import type {
  ListFoodRunsEntry,
  ListFoodRunsPayload,
} from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import type { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'

export default function useFoodRuns() {
  const apiBasePath = '/general/food-runs'
  const messages = 'pages.foodRuns.messages'
  const $permissions = usePermissions()

  const runs = ref<ListFoodRunsEntry[]>([])
  // Tells the empty list of the first load from a party where nobody started a run.
  const isLoaded = ref(false)

  const newestRequest = useNewestRequest()
  const refresh = async () => {
    const payload = await newestRequest(
      async () => await useApiCall<ListFoodRunsPayload>(apiBasePath, {}),
    )
    // An answer older than the newest load is dropped, a failed reload keeps the list that is shown.
    if (payload) {
      runs.value = payload
      isLoaded.value = true
    }
  }

  const get = async (id: number) => {
    return await useApiCall<GetFoodRunResponse>(`${apiBasePath}/${id}`, {})
  }

  // The changes do not reload on their own: the pages reload on the dialog's events and on the live updates.
  const create = async (body: CreateFoodRunBody) => {
    const payload = await useApiCall<{ id: number }>(
      apiBasePath,
      { method: 'post', body },
      `${messages}.create`,
    )
    return payload ? payload.id : null
  }

  const put = async (path: string, body: object, message: string) => {
    const payload = await useApiCall(
      `${apiBasePath}/${path}`,
      { method: 'put', body },
      `${messages}.${message}`,
    )
    return Boolean(payload)
  }

  const edit = async (id: number, body: EditFoodRunBody) =>
    await put(`${id}`, body, 'edit')

  const setStatus = async (id: number, status: FoodRunStatus) =>
    await put(`${id}/status`, { status }, 'status')

  const setLines = async (id: number, body: LinesFoodRunBody) =>
    await put(`${id}/lines`, body, 'lines')

  const setPaid = async (id: number, userId: number, paid: boolean) =>
    await put(`${id}/participants/${userId}/paid`, { paid }, 'paid')

  const canHost = computed(() =>
    $permissions.checkPermissionByRouteName('foodRunsHost'),
  )
  const canJoin = computed(() =>
    $permissions.checkPermissionByRouteName('foodRunsJoin'),
  )

  return {
    runs,
    isLoaded,
    refresh,
    get,
    create,
    edit,
    setStatus,
    setLines,
    setPaid,
    canHost,
    canJoin,
  }
}
