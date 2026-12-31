import useApiCall from '~/composables/utils/useApiCall'
import type { LauncherSetting } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'

export default function useLauncherSettings() {
  const apiBasePath = '/admin/launcher-settings'

  // null when the request failed, so the page keeps the settings it shows
  const apiList = async (): Promise<LauncherSetting[] | null> => {
    return await useApiCall<LauncherSetting[]>(apiBasePath, {})
  }

  // The backend replaces the whole list, so the order of the given one is the order of the launcher.ini.
  const apiEdit = async (
    settings: readonly LauncherSetting[],
  ): Promise<LauncherSetting[] | null> => {
    return await useApiCall<LauncherSetting[]>(apiBasePath, {
      method: 'put',
      body: settings,
    })
  }

  return { apiList, apiEdit }
}
