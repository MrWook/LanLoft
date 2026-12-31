import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import useTypes from '~/composables/useTypes'
import {
  type GrantablePermissionEntry,
  type ListPermissionGroupsEntry,
  type ListPermissionGroupsPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import {
  type CreatePermissionGroupBodySchema,
  type CreatePermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/createPermissionGroup.schema'
import {
  type EditPermissionGroupBodySchema,
  type EditPermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/editPermissionGroup.schema'
import { type RemovePermissionGroupPayloadSchema } from '@repo/shared/src/api/admin/permissionGroups/removePermissionGroup.schema'
import {
  ATTENDEE_PERMISSION_GROUP_NAME,
  isPredefinedPermissionGroup,
  isUnremovablePermissionGroup,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'

export interface PermissionArea {
  area: string
  label: string
  permissions: { name: string; label: string }[]
}

export default function usePermissionGroups() {
  const apiBasePath = '/admin/permission-groups'
  const $types = useTypes()

  // the user dialogs offer the groups of the type list
  const reloadTypes = async <Response>(response: Response | null) => {
    if (response) {
      await $types.getTypes()
    }
    return response
  }

  const apiList = async (): Promise<ListPermissionGroupsPayloadSchema> => {
    const response = await useApiCall<ListPermissionGroupsPayloadSchema>(
      apiBasePath,
      {},
    )
    if (!response) {
      return { permissionGroups: [], grantablePermissions: [] }
    }
    return response
  }

  const apiCreate = async (body: CreatePermissionGroupBodySchema) => {
    return await reloadTypes(
      await useApiCall<CreatePermissionGroupPayloadSchema>(apiBasePath, {
        method: 'post',
        body,
      }),
    )
  }

  const apiUpdate = async (
    id: number,
    body: EditPermissionGroupBodySchema,
    onError?: (code: unknown) => boolean,
  ) => {
    return await reloadTypes(
      await useApiCall<EditPermissionGroupPayloadSchema>(
        `${apiBasePath}/${id}`,
        { method: 'put', body },
        undefined,
        onError,
      ),
    )
  }

  const apiDelete = async (id: number) => {
    return await reloadTypes(
      await useApiCall<RemovePermissionGroupPayloadSchema>(
        `${apiBasePath}/${id}`,
        { method: 'delete' },
      ),
    )
  }

  const $permissions = usePermissions()
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('permissionGroupsCreate')
  })
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('permissionGroupsEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('permissionGroupsDelete')
  })

  // A route added without a label still shows up, by its name
  const $i18n = useI18n()
  const labelOf = (key: string, fallback: string) => {
    return $i18n.te(key) ? $i18n.t(key) : fallback
  }
  const permissionLabel = (name: string) => {
    return labelOf(`pages.permissionGroups.permissions.${name}`, name)
  }
  const areaLabel = (area: string) => {
    return labelOf(`pages.permissionGroups.areas.${area}`, area)
  }

  const byLabel = (a: { label: string }, b: { label: string }) => {
    return a.label.localeCompare(b.label)
  }
  const groupByArea = (
    grantablePermissions: GrantablePermissionEntry[],
  ): PermissionArea[] => {
    const areas = new Map<string, PermissionArea>()
    grantablePermissions.forEach(({ name, area }) => {
      if (!areas.has(area)) {
        areas.set(area, { area, label: areaLabel(area), permissions: [] })
      }
      areas.get(area)!.permissions.push({ name, label: permissionLabel(name) })
    })
    return [...areas.values()].sort(byLabel).map((entry) => ({
      ...entry,
      permissions: entry.permissions.sort(byLabel),
    }))
  }

  // migrations grant new permissions to this group by its name, so it keeps it
  const isAttendeeGroup = (group: { name: string }) => {
    return group.name === ATTENDEE_PERMISSION_GROUP_NAME
  }

  // migrations grant new permissions to the predefined groups by their names, so they keep them
  const isPredefinedGroup = (group: { name: string }) => {
    return isPredefinedPermissionGroup(group.name)
  }

  // the backend keeps admin and user, and the users of a group need another one first
  const isRemovableGroup = (group: ListPermissionGroupsEntry) => {
    return !isUnremovablePermissionGroup(group.name) && group.userCount === 0
  }

  return {
    apiList,
    apiCreate,
    apiUpdate,
    apiDelete,
    isAllowedToAdd,
    isAllowedToUpdate,
    isAllowedToDelete,
    permissionLabel,
    areaLabel,
    groupByArea,
    isAttendeeGroup,
    isPredefinedGroup,
    isRemovableGroup,
  }
}
