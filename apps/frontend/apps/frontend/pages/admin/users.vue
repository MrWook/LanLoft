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
      <DataTableCards
        v-model="selectedIds"
        :headers="headers"
        :items="visibleUsers"
        item-value="id"
        :show-select="$users.isAllowedToApprove.value"
        :items-per-page="itemsPerPage"
        :hide-default-footer="fitsOnFirstPage(data)"
        :loading="status === 'pending'"
      >
        <template v-if="$users.isAllowedToApprove.value" #top>
          <div class="approval-bar" data-testid="users-approval-bar">
            <VChip
              v-if="pendingCount > 0 || isFilteredToPending"
              :color="isFilteredToPending ? 'amber' : undefined"
              :variant="isFilteredToPending ? 'flat' : 'outlined'"
              data-testid="users-pending-chip"
              @click="togglePendingFilter"
            >
              {{
                $t(
                  'pages.users.pendingCount',
                  { count: pendingCount },
                  pendingCount,
                )
              }}
            </VChip>
            <VSpacer />
            <VBtn
              color="primary"
              :disabled="selectedPendingIds.length === 0"
              data-testid="users-approve-selected"
              @click="onApprove(selectedPendingIds)"
            >
              {{ $t('pages.users.approveSelected') }}
            </VBtn>
          </div>
        </template>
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
          <VBtn
            v-if="isPending(item) && $users.isAllowedToApprove.value"
            :icon="mdiCheck"
            :aria-label="$t('pages.users.approve')"
            color="success"
            data-testid="button-approve"
            density="compact"
            variant="plain"
            @click.stop="onApprove([item.id])"
          />
          <ButtonEdit
            v-if="$users.isAllowedToUpdate.value"
            @click.stop="openEdit(item)"
          />
          <!-- Rejecting a sign-up deletes the account, so it asks like a delete. -->
          <VBtn
            v-if="isPending(item) && $users.isAllowedToDelete.value"
            :icon="mdiClose"
            :aria-label="$t('pages.users.reject')"
            color="error"
            data-testid="button-reject"
            density="compact"
            variant="plain"
            @click.stop="onDelete(item)"
          />
          <ButtonDelete
            v-else-if="$users.isAllowedToDelete.value && !item.isSuper"
            @click.stop="onDelete(item)"
          />
        </template>
      </DataTableCards>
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
      :item-name="confirmDialogData?.username"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import DataTableCards from '~/components/common/DataTableCards.vue'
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
import { mdiCheck, mdiClose } from '@mdi/js'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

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

// Another admin may approve or reject while this page is open.
useLiveUpdates(LiveUpdateTopic.USERS, refresh)

const isPending = (item: ListUserEntry) => item.status === UserStatus.REGISTERED
// The list holds every user and follows the live updates, so it counts the sign-ups without a request of its own.
const pendingCount = computed(
  () => data.value.filter((user) => isPending(user)).length,
)
const isFilteredToPending = computed(
  () => $users.statusFilter.value === UserStatus.REGISTERED,
)
const togglePendingFilter = () => {
  $users.statusFilter.value = isFilteredToPending.value
    ? null
    : UserStatus.REGISTERED
}
const visibleUsers = computed(() => {
  const filter = $users.statusFilter.value
  return filter
    ? data.value.filter((user) => user.status === filter)
    : data.value
})

const selectedIds = ref<number[]>([])
// A selected user may have been approved or blocked meanwhile, and the filter may hide a selected one: only the
// visible sign-ups are sent.
const selectedPendingIds = computed(() =>
  visibleUsers.value
    .filter((user) => isPending(user) && selectedIds.value.includes(user.id))
    .map((user) => user.id),
)
const onApprove = async (ids: number[]) => {
  const approved = await $users.approve(ids)
  // A failed request keeps the selection, so the admin can try again.
  if (approved === null) {
    return
  }
  selectedIds.value = []
  // The approved users turn active right here, and the live update of the same request reloads the list. Only when
  // some were not approved, because another admin handled them first, does the page ask at once.
  data.value = data.value.map((user) =>
    approved.includes(user.id) ? { ...user, status: UserStatus.ACTIVE } : user,
  )
  if (approved.length < ids.length) {
    await refresh()
  }
}

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.system.users'),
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
.approval-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
}
</style>
