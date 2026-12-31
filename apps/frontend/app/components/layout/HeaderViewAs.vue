<template>
  <VMenu v-if="isAllowed" location="bottom end">
    <template #activator="{ props: menuProps }">
      <VBtn
        v-bind="menuProps"
        icon
        class="d-none d-sm-flex"
        :aria-label="$t('layout.viewAs.menu')"
        data-testid="header-view-as"
      >
        <VIcon :icon="mdiEyeOutline" />
        <VTooltip activator="parent" location="bottom">
          {{ $t('layout.viewAs.menu') }}
        </VTooltip>
      </VBtn>
    </template>
    <VList density="compact" data-testid="header-view-as-list">
      <VListSubheader>{{ $t('layout.viewAs.pick') }}</VListSubheader>
      <VListItem
        v-for="group in groups"
        :key="group.id"
        :title="group.name"
        data-testid="header-view-as-group"
        @click="startViewAs(group.id)"
      />
    </VList>
  </VMenu>
</template>

<script lang="ts" setup>
import { mdiEyeOutline } from '@mdi/js'
import usePermissions from '~/composables/usePermissions'
import useTypes from '~/composables/useTypes'
import useUser from '~/composables/useUser'
import { ADMIN_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import { VIEW_AS_PERMISSION } from '@repo/shared/src/api/authenticate/viewAs.schema'

const { user, startViewAs } = useUser()
const { checkPermissionByRouteName } = usePermissions()
const { types } = useTypes()

// The admin group would show nothing new, so the backend refuses it. During a view the permissions are those of the
// viewed group, which may not hold the permission, so the view itself tells the picker is the admin's: the backend
// checks the real permission and switches the view directly.
const isAllowed = computed(() => {
  return (
    user.value.isLoggedIn &&
    (!!user.value.viewAs || checkPermissionByRouteName(VIEW_AS_PERMISSION))
  )
})
const groups = computed(() => {
  return types.value.permissionGroups.filter(
    (group) => group.name !== ADMIN_PERMISSION_GROUP_NAME,
  )
})
</script>
