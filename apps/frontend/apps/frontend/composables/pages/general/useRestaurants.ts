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

  // A failed load answers an empty list, so the picker of the run dialog simply stays away.
  const list = async () =>
    (await useApiCall<Restaurant[]>(`${foodRunsPath}/restaurants`, {})) ?? []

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

  const saveBack = async (runId: number) =>
    Boolean(
      await useApiCall(
        `${foodRunsPath}/${runId}/restaurant`,
        { method: 'put' },
        `${messages}.saveBack`,
      ),
    )

  const edit = async (id: number, body: EditRestaurantBody) =>
    Boolean(
      await useApiCall(
        `/admin/restaurants/${id}`,
        { method: 'put', body },
        `${messages}.edit`,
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
    saveFromRun,
    saveBack,
    edit,
    remove,
    isAllowedToSave,
    isAllowedToManage,
  }
}
