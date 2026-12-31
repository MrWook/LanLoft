import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  EditScreenPanelBody,
  ScreenPanelImagePayload,
} from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import type { ListAdminScreenPanelsPayload } from '@repo/shared/src/api/admin/screen/listScreenPanels.schema'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'

// The custom panels of the big screen, edited in the big screen settings. The settings page lists every panel through
// the admin route, drafts and ended ones included, while the screen's public route sends only the panels on show.
export default function useScreenPanelsAdmin() {
  const apiBasePath = '/admin/screen/panels'

  // null when the request failed, so the list shown stays (useLastLoaded)
  const apiList = async (): Promise<ScreenPanelItem[] | null> => {
    const response = await useApiCall<ListAdminScreenPanelsPayload>(
      apiBasePath,
      {},
    )
    return response?.panels ?? null
  }

  // Without an id the panel is new (POST) and the backend answers with it. With one it is changed (PUT), which answers
  // with an empty body, so the given id is the result.
  const apiSave = async (
    body: EditScreenPanelBody,
    id?: number,
  ): Promise<{ id: number } | null> => {
    if (id === undefined) {
      return await useApiCall<ScreenPanelItem>(apiBasePath, {
        method: 'post',
        body,
      })
    }
    const response = await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
    return response ? { id } : null
  }

  // the backend drops the panel from the setting of the big screen in the same step
  const apiDelete = async (id: number) => {
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // The image goes up in a second request after the panel was saved, like a sponsor's logo.
  const apiSetImage = async (id: number, file: File) => {
    const formData = new FormData()
    formData.append('image', file)

    return await useApiCall<ScreenPanelImagePayload>(
      `${apiBasePath}/${id}/image`,
      {
        method: 'put',
        body: formData,
      },
    )
  }

  const apiRemoveImage = async (id: number) => {
    return await useApiCall<ScreenPanelImagePayload>(
      `${apiBasePath}/${id}/image`,
      {
        method: 'delete',
      },
    )
  }

  const $permissions = usePermissions()
  // the panels have no permission of their own: the routes share the settings' one
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('settingsEdit')
  })

  return {
    apiList,
    apiSave,
    apiDelete,
    apiSetImage,
    apiRemoveImage,
    isAllowedToEdit,
  }
}
