import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  CreateWebhookBody,
  EditWebhookBody,
  FailedWebhookDelivery,
  TestWebhookResponse,
  WebhookItem,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'

// The webhooks of the settings: the receivers outside LanLoft (e.g. a Discord channel) that get the public
// announcements and the results of the tournaments.
export default function useWebhooks() {
  const apiBasePath = '/admin/settings/webhooks'
  const messages = 'pages.settings.webhooks.messages'

  // null when the request failed, so the caller can keep the list it shows
  const apiList = async () => {
    return await useApiCall<WebhookItem[]>(apiBasePath, {})
  }

  // The create sends the URL always, the edit only when a new one was typed, as the list never shows the stored one.
  // onError lets the dialog show a refused URL under its field.
  const apiSave = async (
    body: CreateWebhookBody | EditWebhookBody,
    id: number | undefined,
    onError?: (code: unknown) => boolean,
  ): Promise<boolean> => {
    if (id === undefined) {
      const created = await useApiCall<{ id: number }>(
        apiBasePath,
        { method: 'post', body },
        `${messages}.save`,
        onError,
      )
      return Boolean(created)
    }
    const edited = await useApiCall<true>(
      `${apiBasePath}/${id}`,
      { method: 'put', body },
      `${messages}.save`,
      onError,
    )
    return Boolean(edited)
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<true>(
      `${apiBasePath}/${id}`,
      { method: 'delete' },
      `${messages}.remove`,
    )
  }

  // The list shows what the receiver answered, so the test needs no toast of its own.
  const apiTest = async (id: number) => {
    return await useApiCall<TestWebhookResponse>(
      `${apiBasePath}/${id}/test`,
      { method: 'post' },
      `${messages}.test`,
    )
  }

  const apiListFailed = async (id: number) => {
    return await useApiCall<FailedWebhookDelivery[]>(
      `${apiBasePath}/${id}/failed`,
      {},
    )
  }

  const apiClearFailed = async (id: number) => {
    return await useApiCall<true>(
      `${apiBasePath}/${id}/failed`,
      { method: 'delete' },
      `${messages}.clearFailed`,
    )
  }

  const $permissions = usePermissions()
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('settingsWebhooksEdit')
  })

  return {
    apiList,
    apiSave,
    apiDelete,
    apiTest,
    apiListFailed,
    apiClearFailed,
    isAllowedToEdit,
  }
}
