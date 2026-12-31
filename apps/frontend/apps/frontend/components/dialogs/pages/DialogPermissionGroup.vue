<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.permissionGroups.dialog.header')"
    :edit-title="$t('pages.permissionGroups.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.permissionGroups.dialog.name')"
            :rules="[ruleRequire]"
            :disabled="isAttendeeGroup"
            :hint="
              isAttendeeGroup
                ? $t('pages.permissionGroups.dialog.attendeeName')
                : ''
            "
            :persistent-hint="isAttendeeGroup"
          />
        </VCol>
        <VCol cols="12">
          <h3 class="permissions-title">
            {{ $t('pages.permissionGroups.dialog.permissions') }}
          </h3>
          <section
            v-for="area in areas"
            :key="area.area"
            class="permission-area"
            :data-testid="`permission-area-${area.area}`"
          >
            <!-- checks all permissions of the area, partly checked while only some of them are -->
            <VCheckbox
              class="permission-area-checkbox"
              :model-value="isAreaChecked(area)"
              :indeterminate="isAreaPartlyChecked(area)"
              :label="area.label"
              :aria-label="
                $t('pages.permissionGroups.dialog.allOfArea', {
                  area: area.label,
                })
              "
              density="compact"
              hide-details
              @update:model-value="checkArea(area, Boolean($event))"
            />
            <div class="permission-list">
              <VCheckbox
                v-for="permission in area.permissions"
                :key="permission.name"
                v-model="model.routeNames"
                :value="permission.name"
                :label="permission.label"
                density="compact"
                :hint="
                  isFullAdmin(permission.name)
                    ? $t('pages.permissionGroups.dialog.fullAdmin')
                    : undefined
                "
                :persistent-hint="isFullAdmin(permission.name)"
                :hide-details="!isFullAdmin(permission.name)"
              />
            </div>
          </section>
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import { ruleRequire } from '~/utils/formRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import usePermissionGroups, {
  type PermissionArea,
} from '~/composables/pages/admin/usePermissionGroups'
import {
  type GrantablePermissionEntry,
  type ListPermissionGroupsEntry,
} from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import { type CreatePermissionGroupBodySchema } from '@repo/shared/src/api/admin/permissionGroups/createPermissionGroup.schema'
import { FULL_ADMIN_PERMISSIONS } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'

export interface Props {
  modelValue: boolean
  data?: ListPermissionGroupsEntry
  grantablePermissions: GrantablePermissionEntry[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $permissionGroups = usePermissionGroups()

const isEdit = computed(() => {
  return Boolean(props.data)
})
const isAttendeeGroup = computed(() => {
  return Boolean(props.data && $permissionGroups.isAttendeeGroup(props.data))
})

const areas = computed(() => {
  return $permissionGroups.groupByArea(props.grantablePermissions)
})

const model = ref<CreatePermissionGroupBodySchema>({
  name: '',
  routeNames: [],
})

const resetForm = () => {
  model.value = { name: '', routeNames: [] }
}

const dialogClose = () => {
  isDialogOpen.value = false
}

const isFullAdmin = (name: string) => {
  return FULL_ADMIN_PERMISSIONS.includes(name)
}

const namesOf = (area: PermissionArea) => {
  return area.permissions.map((permission) => permission.name)
}
const isAreaChecked = (area: PermissionArea) => {
  return namesOf(area).every((name) => model.value.routeNames.includes(name))
}
const isAreaPartlyChecked = (area: PermissionArea) => {
  return (
    !isAreaChecked(area) &&
    namesOf(area).some((name) => model.value.routeNames.includes(name))
  )
}
const checkArea = (area: PermissionArea, isChecked: boolean) => {
  const others = model.value.routeNames.filter(
    (name) => !namesOf(area).includes(name),
  )
  model.value.routeNames = isChecked ? [...others, ...namesOf(area)] : others
}

// add
const onSave = async () => {
  const response = await $permissionGroups.apiCreate(model.value)
  if (response) {
    $emit('save', { ...model.value, id: response.id })
    resetForm()
    dialogClose()
  }
}

// Edit: the group also holds permissions of routes that don't exist (yet), which the backend keeps and refuses to
// grant, so the form has only the grantable ones
watch(
  [() => props.data, () => props.grantablePermissions],
  ([newModelData, grantablePermissions]) => {
    if (newModelData) {
      const grantableNames = grantablePermissions.map(
        (permission) => permission.name,
      )
      model.value = {
        name: newModelData.name,
        routeNames: newModelData.routeNames.filter((name) =>
          grantableNames.includes(name),
        ),
      }
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  const success = await $permissionGroups.apiUpdate(props.data!.id, model.value)
  if (success) {
    $emit('edit', { ...model.value, id: props.data!.id })
    resetForm()
    dialogClose()
  }
}
</script>

<style lang="scss" scoped>
.permissions-title {
  margin-bottom: 8px;
  font-size: 1rem;
  font-weight: 600;
}

.permission-area + .permission-area {
  margin-top: 8px;
}

.permission-area-checkbox :deep(.v-label) {
  font-weight: 600;
}

// below the checkbox of the area, in line with its label
.permission-list {
  padding-left: 32px;
}
</style>
