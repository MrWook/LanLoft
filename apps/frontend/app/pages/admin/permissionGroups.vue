<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="permissionGroups"
        :header-content="$t('pages.permissionGroups.description')"
        :allowed="$permissionGroups.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
      <DataTableCards
        :headers="headers"
        :items="data.permissionGroups"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data.permissionGroups)"
        :loading="status === 'pending'"
      >
        <template #[`item.name`]="{ item }">
          <span data-testid="permission-group-name">{{ item.name }}</span>
          <div
            v-if="$permissionGroups.isPredefinedGroup(item)"
            class="permission-group-description text-body-2 text-medium-emphasis"
            data-testid="permission-group-description"
          >
            {{ $t(`pages.permissionGroups.predefined.${item.name}`) }}
          </div>
        </template>
        <template #[`item.permissions`]="{ item }">
          {{ countGrantable(item) }} / {{ data.grantablePermissions.length }}
        </template>
        <template #[`item.actions`]="{ item }">
          <VBtn
            v-if="isViewAsAllowed(item)"
            :icon="mdiEyeOutline"
            :aria-label="
              $t('pages.permissionGroups.viewAs', {
                name: shortName(item.name),
              })
            "
            density="compact"
            variant="plain"
            data-testid="button-view-as"
            @click.stop="startViewAs(item.id)"
          />
          <ButtonEdit
            v-if="$permissionGroups.isAllowedToUpdate.value"
            :label="item.name"
            @click.stop="openEdit(item)"
          />
          <ButtonDelete
            v-if="
              $permissionGroups.isAllowedToDelete.value &&
              $permissionGroups.isRemovableGroup(item)
            "
            :label="item.name"
            @click.stop="onDelete(item)"
          />
          <!-- says why a group has no delete button instead of leaving its row a gap -->
          <VTooltip
            v-else-if="$permissionGroups.isAllowedToDelete.value"
            :text="keepReason(item)"
            location="top"
          >
            <template #activator="{ props: tooltip }">
              <VIcon
                v-bind="tooltip"
                :icon="mdiLockOutline"
                :aria-label="keepReason(item)"
                role="img"
                tabindex="0"
                size="small"
                class="ml-1 text-medium-emphasis"
                data-testid="permission-group-keep-reason"
              />
            </template>
          </VTooltip>
        </template>
      </DataTableCards>
    </VCol>
    <DialogPermissionGroup
      v-if="
        $permissionGroups.isAllowedToAdd.value ||
        $permissionGroups.isAllowedToUpdate.value
      "
      v-model="isDialogEditAddOpen"
      :data="editData"
      :grantable-permissions="data.grantablePermissions"
      :attendee-route-names="attendeeRouteNames"
      @save="refresh"
      @edit="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
import type { DataTableHeader } from '~/types'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogPermissionGroup from '~/components/dialogs/pages/DialogPermissionGroup.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import usePermissionGroups from '~/composables/pages/admin/usePermissionGroups'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import shortName from '~/utils/shortName'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import { mdiEyeOutline, mdiLockOutline } from '@mdi/js'
import { VIEW_AS_PERMISSION } from '@repo/shared/src/api/authenticate/viewAs.schema'
import {
  ADMIN_PERMISSION_GROUP_NAME,
  isUnremovablePermissionGroup,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import type { ListPermissionGroupsEntry } from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

const $permissionGroups = usePermissionGroups()
const {
  data: loaded,
  refresh,
  status,
} = await useAsyncData('permission-group-list', async () => {
  return await $permissionGroups.apiList()
})
// a failed reload keeps the list shown
const data = useLastLoaded(loaded, {
  permissionGroups: [],
  grantablePermissions: [],
})
const isLoadFailed = useLoadFailed(loaded)

// The admin group would show nothing new, so the backend refuses it. A view in progress is switched directly, and its
// permissions are the viewed group's, so the view itself tells the admin holds the permission (the backend checks it).
const { user, startViewAs } = useUser()
const { checkPermissionByRouteName } = usePermissions()
const isViewAsAllowed = (group: ListPermissionGroupsEntry) => {
  return (
    group.name !== ADMIN_PERMISSION_GROUP_NAME &&
    (!!user.value.viewAs || checkPermissionByRouteName(VIEW_AS_PERMISSION))
  )
}

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.system.permissionGroups')),
})

const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.permissionGroups.table.name'),
    key: 'name',
  },
  {
    title: $i18n.t('pages.permissionGroups.table.users'),
    key: 'userCount',
  },
  {
    title: $i18n.t('pages.permissionGroups.table.permissions'),
    key: 'permissions',
  },
  {
    title: $i18n.t('pages.permissionGroups.table.actions'),
    key: 'actions',
  },
]

// The page shows the count next to the total, which tells a group holding a few permissions from one holding nearly
// all. The ones seeded for routes that don't exist yet can't be granted in the dialog either, so neither counts them.
const countGrantable = (group: ListPermissionGroupsEntry) => {
  return data.value.grantablePermissions.filter((permission) =>
    group.routeNames.includes(permission.name),
  ).length
}

// the backend keeps admin and user, and a group with users needs them moved first
const keepReason = (group: ListPermissionGroupsEntry) => {
  if (isUnremovablePermissionGroup(group.name)) {
    return $i18n.t('pages.permissionGroups.keep.predefined')
  }
  return $i18n.t(
    'pages.permissionGroups.keep.hasUsers',
    { count: group.userCount },
    group.userCount,
  )
}

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListPermissionGroupsEntry>()

// The user counts change with the users' groups, so the users' topic is followed too. A reload while the dialog is
// open would hand it new lists, which makes it rebuild its form and drop what the admin typed, so it waits until the
// dialog closes. The dialog sends the version of the group it was opened with, so a save is refused if it changed.
const reload = { isMissed: false }
useLiveUpdates(
  [LiveUpdateTopic.PERMISSION_GROUPS, LiveUpdateTopic.USERS],
  async () => {
    if (isDialogEditAddOpen.value) {
      reload.isMissed = true
      return
    }
    await refresh()
  },
)
watch(isDialogEditAddOpen, async (isOpen) => {
  if (!isOpen && reload.isMissed) {
    reload.isMissed = false
    await refresh()
  }
})

// every group holds the permissions of the attendee group, which holds them itself
const attendeeRouteNames = computed(() => {
  if (editData.value && $permissionGroups.isAttendeeGroup(editData.value)) {
    return []
  }
  return (
    data.value.permissionGroups.find((group) =>
      $permissionGroups.isAttendeeGroup(group),
    )?.routeNames ?? []
  )
})

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListPermissionGroupsEntry>()
const onConfirmRemove = async (event: ListPermissionGroupsEntry) => {
  const success = await $permissionGroups.apiDelete(event.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
// the name of a card's title keeps its weight, the description below it doesn't
.permission-group-description {
  font-weight: 400;
}
</style>
