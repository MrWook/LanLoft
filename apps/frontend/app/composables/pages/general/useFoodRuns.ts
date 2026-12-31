import useApiCall from '~/composables/utils/useApiCall'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import usePermissions from '~/composables/usePermissions'
import type { CreateFoodRunBody } from '@repo/shared/src/api/general/foodRuns/createFoodRun.schema'
import type { EditFoodRunBody } from '@repo/shared/src/api/general/foodRuns/editFoodRun.schema'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { MenuItemFoodRunBody } from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import type { LinesFoodRunBody } from '@repo/shared/src/api/general/foodRuns/linesFoodRun.schema'
import type { PaidFoodRunBody } from '@repo/shared/src/api/general/foodRuns/paidFoodRun.schema'
import type { StatusFoodRunPayload } from '@repo/shared/src/api/general/foodRuns/statusFoodRun.schema'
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
  // The last answer, undefined while the first load is on its way, so a first load that failed says so instead of
  // showing nothing.
  const lastAnswer = shallowRef<ListFoodRunsPayload | null>()
  const isLoadFailed = useLoadFailed(lastAnswer)

  const newestRequest = useNewestRequest()
  const refresh = async () => {
    const payload = await newestRequest(
      async () => await useApiCall<ListFoodRunsPayload>(apiBasePath, {}),
    )
    if (payload !== undefined) {
      lastAnswer.value = payload
    }
    // An answer older than the newest load is dropped, a failed reload keeps the list that is shown.
    if (payload) {
      runs.value = payload
      isLoaded.value = true
    }
  }

  // The error handler lets a page tell a run that does not exist from a load that failed.
  const get = async (id: number, onError?: (code: unknown) => boolean) =>
    await useApiCall<GetFoodRunResponse>(
      `${apiBasePath}/${id}`,
      {},
      undefined,
      onError,
    )

  // The changes do not reload on their own: the pages reload on the dialog's events and on the live updates. A DELETE
  // goes without a body.
  const request = async <Response>(
    method: 'post' | 'put' | 'delete',
    path: string,
    body: object | undefined,
    message: string,
  ) =>
    await useApiCall<Response>(
      `${apiBasePath}${path}`,
      body === undefined ? { method } : { method, body },
      `${messages}.${message}`,
    )

  // The error handler lets the create dialog react to a restaurant that was deleted meanwhile.
  const create = async (
    body: CreateFoodRunBody,
    onError?: (code: unknown) => boolean,
  ) => {
    const payload = await useApiCall<{ id: number }>(
      apiBasePath,
      { method: 'post', body },
      `${messages}.create`,
      onError,
    )
    return payload ? payload.id : null
  }

  const put = async (path: string, body: object, message: string) =>
    Boolean(await request('put', path, body, message))

  const edit = async (id: number, body: EditFoodRunBody) =>
    await put(`/${id}`, body, 'edit')

  // A cancel answers what it leaves to settle by hand, which the page shows whoever canceled; null when it failed.
  const setStatus = async (id: number, status: FoodRunStatus) =>
    await request<StatusFoodRunPayload>(
      'put',
      `/${id}/status`,
      { status },
      'status',
    )

  const setLines = async (id: number, body: LinesFoodRunBody) =>
    await put(`/${id}/lines`, body, 'lines')

  const setPaid = async (id: number, userId: number, body: PaidFoodRunBody) =>
    await put(`/${id}/participants/${userId}/paid`, body, 'paid')

  const addMenuItem = async (id: number, body: MenuItemFoodRunBody) => {
    const payload = await request<{ id: number }>(
      'post',
      `/${id}/menu`,
      body,
      'menuAdd',
    )
    return payload ? payload.id : null
  }

  const editMenuItem = async (
    id: number,
    itemId: number,
    body: MenuItemFoodRunBody,
  ) => await put(`/${id}/menu/${itemId}`, body, 'menuEdit')

  const removeMenuItem = async (id: number, itemId: number) =>
    Boolean(
      await request('delete', `/${id}/menu/${itemId}`, undefined, 'menuRemove'),
    )

  const canHost = computed(() =>
    $permissions.checkPermissionByRouteName('foodRunsHost'),
  )
  const canJoin = computed(() =>
    $permissions.checkPermissionByRouteName('foodRunsJoin'),
  )

  return {
    runs,
    isLoaded,
    isLoadFailed,
    refresh,
    get,
    create,
    edit,
    setStatus,
    setLines,
    setPaid,
    addMenuItem,
    editMenuItem,
    removeMenuItem,
    canHost,
    canJoin,
  }
}
