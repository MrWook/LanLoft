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
    <VCol cols="12" class="entry-row">
      <DataTableCards
        :headers="headers"
        :items="data.permissionGroups"
        item-value="id"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data.permissionGroups)"
        :loading="status === 'pending'"
      >
        <template #[`item.permissions`]="{ item }">
          {{ countGrantable(item) }}
        </template>
        <template #[`item.actions`]="{ item }">
          <ButtonEdit
            v-if="$permissionGroups.isAllowedToUpdate.value"
            @click.stop="openEdit(item)"
          />
          <ButtonDelete
            v-if="
              $permissionGroups.isAllowedToDelete.value && isRemovable(item)
            "
            @click.stop="onDelete(item)"
          />
        </template>
      </DataTableCards>
    </VCol>
    <DialogPermissionGroup
      v-if="
        $permissionGroups.isAllowedToAdd.value ||
        $permissionGroups.isAllowedToUpdate.value
      "
      v-model="isDialogEditAddOpen"
      :data="editData!"
      :grantable-permissions="data.grantablePermissions"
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
import { type ListPermissionGroupsEntry } from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

const $permissionGroups = usePermissionGroups()
const { data, refresh, status } = await useAsyncData(
  'permission-group-list',
  async () => {
    return await $permissionGroups.apiList()
  },
  {
    default() {
      return { permissionGroups: [], grantablePermissions: [] }
    },
  },
)

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.permissionGroups'),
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

// the ones seeded for routes that don't exist yet can't be granted in the dialog either
const countGrantable = (group: ListPermissionGroupsEntry) => {
  return data.value.grantablePermissions.filter((permission) =>
    group.routeNames.includes(permission.name),
  ).length
}

// the backend keeps the group of the attendees, and the users of a group need another one first
const isRemovable = (group: ListPermissionGroupsEntry) => {
  return !$permissionGroups.isAttendeeGroup(group) && group.userCount === 0
}

const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListPermissionGroupsEntry>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListPermissionGroupsEntry>()
const onConfirmRemove = async (event: ListPermissionGroupsEntry) => {
  const success = await $permissionGroups.apiDelete(event.id)
  if (success) {
    await refresh()
  }
}
</script>
