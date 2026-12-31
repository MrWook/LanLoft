<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="users"
        :allowed="$users.isAllowedToAdd.value"
        @add="openAdd"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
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
        <template #top>
          <!-- the list holds every account of the party, so the counter finds one by its names, its group or status -->
          <div class="users-filters">
            <VTextField
              v-model="search"
              :label="$t('pages.users.filters.search')"
              :prepend-inner-icon="mdiMagnify"
              clearable
              hide-details
              density="compact"
              data-testid="users-search"
            />
            <VSelect
              v-model="$users.statusFilter.value"
              :items="statusItems"
              :label="$t('pages.users.table.status')"
              clearable
              hide-details
              density="compact"
              data-testid="users-status-filter"
            />
            <VSelect
              v-model="groupFilter"
              :items="groupItems"
              :label="$t('pages.users.table.permissionGroup')"
              clearable
              hide-details
              density="compact"
              data-testid="users-group-filter"
            />
          </div>
          <div
            v-if="$users.isAllowedToApprove.value"
            class="approval-bar"
            data-testid="users-approval-bar"
          >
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
            <VBtn
              v-if="$users.isAllowedToDelete.value"
              color="error"
              variant="outlined"
              :disabled="selectedPendingIds.length === 0"
              data-testid="users-reject-selected"
              @click="isRejectDialogOpen = true"
            >
              {{ $t('pages.users.rejectSelected') }}
            </VBtn>
          </div>
        </template>
        <!-- the search finds nicknames as well, so the list shows them -->
        <template #[`item.username`]="{ item }">
          <span>{{ item.username }}</span>
          <span
            v-if="item.nickname"
            class="d-block text-caption text-medium-emphasis"
            data-testid="user-nickname"
          >
            {{ item.nickname }}
          </span>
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
            :label="item.username"
            @click.stop="openEdit(item)"
          />
          <!-- Rejecting a sign-up deletes the account, so it asks first, worded as a rejection. -->
          <VBtn
            v-if="isPending(item) && $users.isAllowedToDelete.value"
            :icon="mdiClose"
            :aria-label="$t('pages.users.reject')"
            color="error"
            data-testid="button-reject"
            density="compact"
            variant="plain"
            @click.stop="openReject(item)"
          />
          <ButtonDelete
            v-else-if="$users.isAllowedToDelete.value && !item.isSuper"
            :label="item.username"
            @click.stop="onDelete(item)"
          />
        </template>
      </DataTableCards>
    </VCol>
    <DialogUser
      v-if="$users.isAllowedToAdd.value || $users.isAllowedToUpdate.value"
      v-model="isDialogEditAddOpen"
      :data="editData"
      @save="refresh"
      @edit="refresh"
    />
    <!-- names what goes with the account and points to Blocked, which keeps it -->
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :text="deleteText"
      irreversible
      @confirm="onConfirmRemove"
    />
    <DialogConfirm
      v-model="isRejectOneDialogOpen"
      :data="rejectData"
      :text="rejectText"
      :confirm-text="$t('pages.users.reject')"
      @confirm="onRejectOne"
    />
    <DialogConfirm
      v-model="isRejectDialogOpen"
      :data="null"
      :text="
        $t(
          'pages.users.rejectSelectedConfirm',
          { count: selectedPendingIds.length },
          selectedPendingIds.length,
        )
      "
      :confirm-text="$t('pages.users.rejectSelected')"
      @confirm="onRejectSelected"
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
import type { ListUserEntry } from '@repo/shared/src/api/admin/users/listUser.schema'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import { mdiCheck, mdiClose, mdiMagnify } from '@mdi/js'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import LoadFailed from '~/components/common/LoadFailed.vue'
import fitsOnFirstPage, { itemsPerPage } from '~/utils/fitsOnFirstPage'

const statusColors: Record<UserStatus, string> = {
  [UserStatus.ACTIVE]: 'green',
  [UserStatus.REGISTERED]: 'amber',
  [UserStatus.BLOCKED]: 'red',
  [UserStatus.DELETED]: 'grey',
}

const $i18n = useI18n()
const $types = useTypes()
const getPermissionGroup = (item: ListUserEntry) => {
  if (item.isSuper) {
    return $i18n.t('pages.users.superUser')
  }
  return $types.getPermissionName(item.permissionGroupId)
}
const $users = useUsers()
const {
  data: loaded,
  refresh,
  status,
} = await useAsyncData('user-list', async () => {
  return await $users.apiList()
})
// a failed reload keeps the list shown
const data = useLastLoaded(loaded, [])
const isLoadFailed = useLoadFailed(loaded)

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
const statusItems = computed(() =>
  Object.values(UserStatus).map((value) => ({
    value,
    title: $i18n.t(`pages.users.status.${value}`),
  })),
)
const groupItems = computed(() =>
  $types.types.value.permissionGroups.map((group) => ({
    value: group.id,
    title: group.name,
  })),
)
const groupFilter = ref<number | null>(null)
// The username and the nickname, since an attendee at the desk may give either
const search = ref<string | null>('')
const matchesSearch = (user: ListUserEntry, text: string) =>
  [user.username, user.nickname].some((name) =>
    name?.toLowerCase().includes(text),
  )
const visibleUsers = computed(() => {
  const statusFilter = $users.statusFilter.value
  const groupId = groupFilter.value
  const text = (search.value ?? '').trim().toLowerCase()
  return data.value.filter(
    (user) =>
      (!statusFilter || user.status === statusFilter) &&
      (groupId === null || user.permissionGroupId === groupId) &&
      (!text || matchesSearch(user, text)),
  )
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

// Rejecting deletes the accounts, so it asks first like the reject of a single row.
const isRejectDialogOpen = ref(false)
const onRejectSelected = async () => {
  await $users.reject(selectedPendingIds.value)
  // Some may have failed or been handled by another admin, so the list reloads whatever came back.
  selectedIds.value = []
  await refresh()
}

const rejectData = ref<ListUserEntry | null>(null)
const isRejectOneDialogOpen = ref(false)
const openReject = (item: ListUserEntry) => {
  rejectData.value = item
  isRejectOneDialogOpen.value = true
}
const rejectText = computed(() =>
  $i18n.t('pages.users.rejectConfirm', {
    name: rejectData.value?.username ?? '',
  }),
)
// A refused rejection (another admin approved the sign-up meanwhile) reloads too, so the list shows the current state.
const onRejectOne = async (item: ListUserEntry) => {
  await $users.reject([item.id])
  await refresh()
}

useHead({
  title: computed(() => $i18n.t('menu.system.users')),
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
const deleteText = computed(() =>
  $i18n.t('pages.users.deleteConfirm', {
    name: confirmDialogData.value?.username ?? '',
  }),
)
const onConfirmRemove = async (event: ListUserEntry) => {
  const success = await $users.apiDelete(event.id)
  if (success) {
    await refresh()
  }
}
</script>

<style lang="scss" scoped>
.users-filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px;
  padding: 8px 16px 0;
}

.approval-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
}
</style>
