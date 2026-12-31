import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListAnnouncementsPayloadSchema } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import {
  type CreateAnnouncementBodySchema,
  type CreateAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import { type RemoveAnnouncementPayloadSchema } from '@repo/shared/src/api/general/announcements/removeAnnouncement.schema'

export default function useAnnouncements() {
  const apiBasePath = '/general/announcements'

  const apiList = async () => {
    return await useApiCall<ListAnnouncementsPayloadSchema>(apiBasePath, {})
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
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('announcementsCreate')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('announcementsDelete')
  })

  return {
    apiList,
    apiCreate,
    apiDelete,
    isAllowedToAdd,
    isAllowedToDelete,
  }
}
