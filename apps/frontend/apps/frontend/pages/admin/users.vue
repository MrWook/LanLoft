<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="users"
        :allowed="$users.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>
    <VCol cols="12" class="entry-row">
      <VDataTable
        :headers="headers"
        :items="data"
        item-value="id"
        :loading="status === 'pending'"
      >
        <template #[`item.status`]="{ item }">
          <VChip
            :color="statusColors[item.status]"
            size="small"
            data-testid="user-status"
          >
            {{ $t(`pages.users.status.${item.status}`) }}
          </VChip>
        </template>
        <template #[`item.permissionGroupId`]="{ item }">
          {{ getPermissionGroup(item) }}
        </template>
        <template #[`item.actions`]="{ item }">
          <ButtonDelete
            v-if="$users.isAllowedToDelete.value && !item.isSuper"
            @click.stop="onDelete(item)"
          />
          <!-- the super user cannot be deleted, an invisible button of the same size keeps the edit buttons in line -->
          <VBtn
            v-else-if="$users.isAllowedToDelete.value"
            icon
            density="compact"
            variant="plain"
            class="action-placeholder"
            data-testid="button-delete-placeholder"
            aria-hidden="true"
            tabindex="-1"
            disabled
          />
          <ButtonEdit
            v-if="$users.isAllowedToUpdate.value"
            @click.stop="openEdit(item)"
          />
        </template>
      </VDataTable>
    </VCol>
    <DialogUser
      v-if="$users.isAllowedToAdd.value || $users.isAllowedToUpdate.value"
      v-model="isDialogEditAddOpen"
      :data="editData!"
      @save="refresh"
      @edit="refresh"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import type { DataTableHeader } from '~/types'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useUsers from '~/composables/pages/admin/useUsers'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import DialogUser from '~/components/dialogs/pages/DialogUser.vue'
import useTypes from '~/composables/useTypes'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import { type ListUserEntry } from '@repo/shared/src/api/admin/users/listUser.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const statusColors: Record<UserStatus, string> = {
  [UserStatus.ACTIVE]: 'green',
  [UserStatus.REGISTERED]: 'amber',
  [UserStatus.BLOCKED]: 'red',
  [UserStatus.DELETED]: 'grey',
}

const $types = useTypes()
const getPermissionGroup = (item: ListUserEntry) => {
  if (item.isSuper) {
    return 'superadmin'
  }
  return $types.getPermissionName(item.permissionGroupId)
}
const $users = useUsers()
const { data, refresh, status } = await useAsyncData(
  'user-list',
  async () => {
    return await $users.apiList()
  },
  {
    default() {
      return []
    },
  },
)

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.users'),
})

const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.users.table.username'),
    key: 'username',
  },
  {
    title: $i18n.t('pages.users.table.status'),
    key: 'status',
  },
  {
    title: $i18n.t('pages.users.table.permissionGroup'),
    key: 'permissionGroupId',
  },
  {
    title: $i18n.t('pages.users.table.actions'),
    key: 'actions',
  },
]
const { openAdd, openEdit, isDialogEditAddOpen, editData } =
  useEditAddDialog<ListUserEntry>()

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ListUserEntry>()
const onConfirmRemove = async (event: ListUserEntry) => {
  const success = await $users.apiDelete(event.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.action-placeholder {
  visibility: hidden;
}
</style>
