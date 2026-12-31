import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  ListAnnouncementsPayloadSchema,
  ListAnnouncementsQuerystringSchema,
} from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import type {
  CreateAnnouncementBodySchema,
  CreateAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import type { RemoveAnnouncementPayloadSchema } from '@repo/shared/src/api/general/announcements/removeAnnouncement.schema'
import type { EndTakeoverPayloadSchema } from '@repo/shared/src/api/admin/announcements/endTakeover.schema'
import type { ListAdminAnnouncementsPayloadSchema } from '@repo/shared/src/api/admin/announcements/listAdminAnnouncements.schema'
import type {
  AnnouncementTargetOptionsPayloadSchema,
  EditScheduledAnnouncementBodySchema,
  ListScheduledAnnouncementsPayloadSchema,
  SendScheduledAnnouncementBodySchema,
  SendScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'

export default function useAnnouncements() {
  const apiBasePath = '/general/announcements'

  const apiList = async (query: ListAnnouncementsQuerystringSchema = {}) => {
    return await useApiCall<ListAnnouncementsPayloadSchema>(apiBasePath, {
      query,
    })
  }

  // every announcement with its recipients, for the admin page; null when the request failed, so the page keeps
  // the list it shows (useLastLoaded)
  const apiAdminList = async () => {
    return await useApiCall<ListAdminAnnouncementsPayloadSchema>(
      '/admin/announcements',
      {},
    )
  }

  // the pending ones, which go out at their time; null when the request failed, like apiAdminList
  const apiScheduledList = async () => {
    return await useApiCall<ListScheduledAnnouncementsPayloadSchema>(
      '/admin/announcements/scheduled',
      {},
    )
  }

  const apiScheduledDelete = async (id: number) => {
    return await useApiCall<RemoveAnnouncementPayloadSchema>(
      `/admin/announcements/scheduled/${id}`,
      { method: 'delete' },
    )
  }

  // `expectedSendAt` is the time the form was loaded with: the server refuses an entry that went out or got another
  // time meanwhile (409 `scheduledAnnouncementMoved`), so a stale form never writes a slot already sent back. The
  // error handler lets the dialog close and reload the list on that refusal and on an entry that is gone.
  const apiScheduledEdit = async (
    id: number,
    body: EditScheduledAnnouncementBodySchema,
    onError?: (code: unknown) => boolean,
  ) => {
    return await useApiCall<true>(
      `/admin/announcements/scheduled/${id}`,
      { method: 'put', body },
      undefined,
      onError,
    )
  }

  // Sends a pending one before its time. `sendAt` is the time the list showed: the server refuses a repeating entry
  // that moved on meanwhile (409 `scheduledAnnouncementMoved`), so a second click never sends its next slot too.
  const apiScheduledSend = async (id: number, sendAt: string) => {
    const body: SendScheduledAnnouncementBodySchema = { sendAt }
    return await useApiCall<SendScheduledAnnouncementPayloadSchema>(
      `/admin/announcements/scheduled/${id}/send`,
      { method: 'post', body },
    )
  }

  // the tournaments, permission groups and seating plans the dialog can aim at
  const apiTargets = async () => {
    return await useApiCall<AnnouncementTargetOptionsPayloadSchema>(
      '/admin/announcements/targets',
      {},
    )
  }

  const apiCreate = async (body: CreateAnnouncementBodySchema) => {
    return await useApiCall<CreateAnnouncementPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  // the big screen goes back to its rotation at once; true when it worked
  const apiEndTakeover = async (id: number) => {
    return await useApiCall<EndTakeoverPayloadSchema>(
      `/admin/announcements/${id}/end-takeover`,
      { method: 'post' },
    )
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveAnnouncementPayloadSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'delete',
      },
    )
  }

  const $permissions = usePermissions()
  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('announcementsAdminList')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('announcementsCreate')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('announcementsDelete')
  })
  const isAllowedToDeleteScheduled = computed(() => {
    return $permissions.checkPermissionByRouteName(
      'announcementsScheduledDelete',
    )
  })
  // editing and sending early are one permission, as both change when and to whom it goes
  const isAllowedToEditScheduled = computed(() => {
    return $permissions.checkPermissionByRouteName('announcementsScheduledEdit')
  })

  return {
    apiList,
    apiAdminList,
    apiScheduledList,
    apiScheduledDelete,
    apiScheduledEdit,
    apiScheduledSend,
    apiTargets,
    apiCreate,
    apiEndTakeover,
    apiDelete,
    isAllowedToList,
    isAllowedToAdd,
    isAllowedToDelete,
    isAllowedToDeleteScheduled,
    isAllowedToEditScheduled,
  }
}
