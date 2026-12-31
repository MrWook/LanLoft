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
          {{ countGrantable(item) }}
        </template>
        <template #[`item.actions`]="{ item }">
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

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.system.permissionGroups'),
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
