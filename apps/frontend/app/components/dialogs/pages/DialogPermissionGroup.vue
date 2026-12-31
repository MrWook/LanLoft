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
            :disabled="isPredefinedGroup"
            :hint="
              isPredefinedGroup
                ? $t('pages.permissionGroups.dialog.predefinedName')
                : ''
            "
            :persistent-hint="isPredefinedGroup"
          />
        </VCol>
        <VCol cols="12">
          <h3 class="permissions-title">
            {{ $t('pages.permissionGroups.dialog.permissions') }}
          </h3>
          <p
            v-if="attendeeRouteNames.length"
            class="permissions-inherited text-body-2 text-medium-emphasis"
          >
            {{ $t('pages.permissionGroups.dialog.fromAttendees') }}
          </p>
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
              :disabled="isAreaInherited(area)"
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
              <template v-for="permission in area.permissions">
                <!-- held through the attendee group, so it can't be taken from this one -->
                <VCheckbox
                  v-if="isInherited(permission.name)"
                  :key="`${permission.name}-inherited`"
                  :model-value="true"
                  :label="permission.label"
                  density="compact"
                  disabled
                  hide-details
                />
                <VCheckbox
                  v-else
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
              </template>
            </div>
          </section>
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import usePermissionGroups, {
  type PermissionArea,
} from '~/composables/pages/admin/usePermissionGroups'
import type {
  GrantablePermissionEntry,
  ListPermissionGroupsEntry,
} from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import type { CreatePermissionGroupBodySchema } from '@repo/shared/src/api/admin/permissionGroups/createPermissionGroup.schema'
import { FULL_ADMIN_PERMISSIONS } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'

const { ruleRequire } = useFormRules()

export interface Props {
  modelValue: boolean
  data?: ListPermissionGroupsEntry
  grantablePermissions: GrantablePermissionEntry[]
  // the permissions of the attendee group, which every group holds as well
  attendeeRouteNames?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  data: undefined,
  attendeeRouteNames: () => [],
})
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $permissionGroups = usePermissionGroups()

const isEdit = computed(() => {
  return Boolean(props.data)
})
const isPredefinedGroup = computed(() => {
  return Boolean(props.data && $permissionGroups.isPredefinedGroup(props.data))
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

const isInherited = (name: string) => {
  return props.attendeeRouteNames.includes(name)
}

const namesOf = (area: PermissionArea) => {
  return area.permissions.map((permission) => permission.name)
}
// the inherited permissions count as checked, but stay out of the form
const isHeld = (name: string) => {
  return isInherited(name) || model.value.routeNames.includes(name)
}
const isAreaChecked = (area: PermissionArea) => {
  return namesOf(area).every(isHeld)
}
const isAreaPartlyChecked = (area: PermissionArea) => {
  return !isAreaChecked(area) && namesOf(area).some(isHeld)
}
const isAreaInherited = (area: PermissionArea) => {
  return namesOf(area).every(isInherited)
}
const checkArea = (area: PermissionArea, isChecked: boolean) => {
  const others = model.value.routeNames.filter(
    (name) => !namesOf(area).includes(name),
  )
  const own = namesOf(area).filter((name) => !isInherited(name))
  model.value.routeNames = isChecked ? [...others, ...own] : others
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
// grant, so the form has only the grantable ones. It holds the attendee permissions through the attendee group, so a
// row of its own for one of them stays out of the form as well.
const fillForm = (group: typeof props.data) => {
  if (!group) {
    resetForm()
    return
  }
  const grantableNames = props.grantablePermissions.map(
    (permission) => permission.name,
  )
  model.value = {
    name: group.name,
    routeNames: group.routeNames.filter(
      (name) => grantableNames.includes(name) && !isInherited(name),
    ),
  }
}
useFillOnOpen(props, fillForm)
watch(
  [() => props.grantablePermissions, () => props.attendeeRouteNames],
  () => {
    fillForm(props.data)
  },
)

// Another edit changed the group meanwhile: the dialog closes, and the page's reload shows the group as it is now
const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
  const refusal = { isChanged: false }
  const success = await $permissionGroups.apiUpdate(
    data.id,
    {
      ...model.value,
      loaded: { name: data.name, routeNames: data.routeNames },
    },
    (code) => {
      refusal.isChanged = code === 'permissionGroupChanged'
      // The toast still says why the edit was refused.
      return false
    },
  )
  if (success || refusal.isChanged) {
    $emit('edit', { ...model.value, id: data.id })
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

.permissions-inherited {
  margin-bottom: 8px;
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
