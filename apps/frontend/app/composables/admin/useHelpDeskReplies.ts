import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { Language } from '@repo/shared/src/api/language.schema'
import type {
  HelpDeskReplyCreateBody,
  HelpDeskReplyEditBody,
  HelpDeskReplyEntry,
  HelpDeskReplyOrderBody,
  ListHelpDeskRepliesPayload,
} from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'

// The saved answers of the help desk: whoever takes care of requests reads them, the orga keeps them.
export default function useHelpDeskReplies() {
  const apiBasePath = '/admin/help-desk-replies'

  const apiList = async (language: Language) => {
    return await useApiCall<ListHelpDeskRepliesPayload>(
      `${apiBasePath}?language=${language}`,
      {},
    )
  }

  const apiCreate = async (body: HelpDeskReplyCreateBody) => {
    return await useApiCall<HelpDeskReplyEntry>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: HelpDeskReplyEditBody) => {
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }

  const apiRemove = async (id: number) => {
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // Sends every saved answer of the language in the new order.
  const apiOrder = async (language: Language, ids: readonly number[]) => {
    const body: HelpDeskReplyOrderBody = { language, ids: [...ids] }
    return await useApiCall<true>(`${apiBasePath}/order`, {
      method: 'put',
      body,
    })
  }

  const { checkPermissionByRouteName } = usePermissions()
  // The list is behind helpDeskClaim, so the call of someone without it would only fail.
  const isAllowedToRead = computed(() =>
    checkPermissionByRouteName('helpDeskClaim'),
  )
  // The edits share one permission, which the create route names.
  const isAllowedToManage = computed(() =>
    checkPermissionByRouteName('helpDeskRepliesManage'),
  )

  return {
    apiList,
    apiCreate,
    apiUpdate,
    apiRemove,
    apiOrder,
    isAllowedToRead,
    isAllowedToManage,
  }
}
