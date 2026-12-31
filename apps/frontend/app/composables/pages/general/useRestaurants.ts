import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  EditRestaurantBody,
  Restaurant,
  SaveRestaurantBody,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'

export default function useRestaurants() {
  const foodRunsPath = '/general/food-runs'
  const messages = 'pages.restaurants.messages'
  const $permissions = usePermissions()

  // null on a failed load, so the admin page tells it from no restaurants and keeps the last list it showed
  const listOrNull = async () =>
    await useApiCall<Restaurant[]>(`${foodRunsPath}/restaurants`, {})

  // A failed load answers an empty list, so the picker of the run dialog simply stays away.
  const list = async () => (await listOrNull()) ?? []

  // The error handler lets the save dialog show a taken name under its field.
  const saveFromRun = async (
    runId: number,
    body: SaveRestaurantBody,
    onError?: (code: unknown) => boolean,
  ) =>
    Boolean(
      await useApiCall<{ id: number }>(
        `${foodRunsPath}/${runId}/restaurant`,
        { method: 'post', body },
        `${messages}.save`,
        onError,
      ),
    )

  // The update time of the restaurant the host looked at, so a menu that changed meanwhile is refused.
  const saveBack = async (runId: number, loadedUpdatedAt: string) =>
    Boolean(
      await useApiCall(
        `${foodRunsPath}/${runId}/restaurant`,
        { method: 'put', body: { loadedUpdatedAt } },
        `${messages}.saveBack`,
      ),
    )

  // The error handler lets the dialog close on a restaurant that changed meanwhile.
  const edit = async (
    id: number,
    body: EditRestaurantBody,
    onError?: (code: unknown) => boolean,
  ) =>
    Boolean(
      await useApiCall(
        `/admin/restaurants/${id}`,
        { method: 'put', body },
        `${messages}.edit`,
        onError,
      ),
    )

  const remove = async (id: number) =>
    Boolean(
      await useApiCall(
        `/admin/restaurants/${id}`,
        { method: 'delete' },
        `${messages}.remove`,
      ),
    )

  const isAllowedToSave = computed(() =>
    $permissions.checkPermissionByRouteName('foodRunsRestaurantSave'),
  )
  const isAllowedToManage = computed(() =>
    $permissions.checkPermissionByRouteName('restaurantsManage'),
  )

  return {
    list,
    listOrNull,
    saveFromRun,
    saveBack,
    edit,
    remove,
    isAllowedToSave,
    isAllowedToManage,
  }
}
