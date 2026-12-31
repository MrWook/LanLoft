import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import {
  type ListAnnouncementsPayloadSchema,
  type ListAnnouncementsQuerystringSchema,
} from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import {
  type CreateAnnouncementBodySchema,
  type CreateAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import { type RemoveAnnouncementPayloadSchema } from '@repo/shared/src/api/general/announcements/removeAnnouncement.schema'
import { type ListAdminAnnouncementsPayloadSchema } from '@repo/shared/src/api/admin/announcements/listAdminAnnouncements.schema'
import {
  type AnnouncementTargetOptionsPayloadSchema,
  type ListScheduledAnnouncementsPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'

export default function useAnnouncements() {
  const apiBasePath = '/general/announcements'

  const apiList = async (query: ListAnnouncementsQuerystringSchema = {}) => {
    return await useApiCall<ListAnnouncementsPayloadSchema>(apiBasePath, {
      query,
    })
  }

  // every announcement with its recipients, for the admin page
  const apiAdminList =
    async (): Promise<ListAdminAnnouncementsPayloadSchema> => {
      const response = await useApiCall<ListAdminAnnouncementsPayloadSchema>(
        '/admin/announcements',
        {},
      )
      return response ?? []
    }

  // the pending ones, which go out at their time
  const apiScheduledList =
    async (): Promise<ListScheduledAnnouncementsPayloadSchema> => {
      const response =
        await useApiCall<ListScheduledAnnouncementsPayloadSchema>(
          '/admin/announcements/scheduled',
          {},
        )
      return response ?? []
    }

  const apiScheduledDelete = async (id: number) => {
    return await useApiCall<RemoveAnnouncementPayloadSchema>(
      `/admin/announcements/scheduled/${id}`,
      { method: 'delete' },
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

  return {
    apiList,
    apiAdminList,
    apiScheduledList,
    apiScheduledDelete,
    apiTargets,
    apiCreate,
    apiDelete,
    isAllowedToList,
    isAllowedToAdd,
    isAllowedToDelete,
    isAllowedToDeleteScheduled,
  }
}
