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
        <template #item.permissionGroupId="{ item }">
          {{ getPermissionGroup(item) }}
        </template>
        <template #item.status="{ item }">
          {{ $types.getUserStatus(item) }}
        </template>
        <template #item.actions="{ item }">
          <ButtonDelete
            v-if="$users.isAllowedToDelete && !item.isSuper"
            @click.stop="onDelete(item)"
          />
          <ButtonEdit
            v-if="$users.isAllowedToUpdate"
            @click.stop="openEdit(item)"
          />
        </template>
      </VDataTable>
    </VCol>
    <DialogUser
      v-if="$users.isAllowedToAdd || $users.isAllowedToUpdate"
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
import type { ListUserEntry } from '@repo/db/src/schema/users'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import useUsers from '~/composables/pages/admin/useUsers'
import useEditAddDialog from '~/composables/utils/useEditAddDialog'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import useTypes from '~/composables/useTypes'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vuee'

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
// here is custom page stuff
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
  useConfirmationDialog<TimetableEvent>()
const onConfirmRemove = async (event: TimetableEvent) => {
  const success = await $users.apiDelete(event.id)
  if (success) {
    await refresh()
  }
}
</script>
