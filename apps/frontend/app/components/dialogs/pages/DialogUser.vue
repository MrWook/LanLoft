<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.users.dialog.header')"
    :edit-title="$t('pages.users.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.username"
            name="username"
            :label="$t('pages.users.dialog.username')"
            :rules="[ruleFilled, ruleUsername]"
            :maxlength="USERNAME_MAX_LENGTH"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.password"
            name="password"
            :label="$t('pages.users.dialog.password')"
            autocomplete="new-password"
            :rules="passwordFieldRules"
            :maxlength="PASSWORD_MAX_LENGTH"
            :hint="
              isEdit ? $t('pages.users.dialog.passwordKeepHint') : undefined
            "
            :persistent-hint="isEdit"
            type="password"
          />
        </VCol>
        <VCol cols="12">
          <!-- whoever sets a password for someone else knows it, so the user replaces it on the next login -->
          <VCheckbox
            v-model="model.mustChangePassword"
            name="mustChangePassword"
            :label="$t('pages.users.dialog.mustChangePassword')"
            hide-details
          />
        </VCol>
        <VCol v-if="canGrantSuper" cols="12">
          <VCheckbox
            v-model="model.isSuper"
            name="isSuper"
            :label="$t('pages.users.dialog.isSuper')"
            hide-details
          />
        </VCol>
        <!-- a super user keeps their group and status, so they are only shown without the flag -->
        <VCol v-if="!model.isSuper" cols="12">
          <VSelect
            v-model="model.permissionGroupId"
            name="permissionGroupId"
            :label="$t('pages.users.dialog.permissionGroupId')"
            :rules="[ruleRequire]"
            :items="permissionGroups"
            item-title="name"
            item-value="id"
          />
        </VCol>
        <VCol v-if="!model.isSuper" cols="12">
          <VSelect
            v-model="model.status"
            name="status"
            :label="$t('pages.users.dialog.status')"
            :rules="[ruleRequire]"
            :items="statusOptions"
            item-title="name"
            item-value="id"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useTypes from '~/composables/useTypes'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useUsers from '~/composables/pages/admin/useUsers'
import useUser from '~/composables/useUser'
import type { ListUserEntry } from '@repo/shared/src/api/admin/users/listUser.schema'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import {
  type CreateUserBodySchema,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
} from '@repo/shared/src/api/admin/users/createUser.schema'

const { ruleFilled, ruleMinLength, ruleRequire, ruleUsername } = useFormRules()

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: Omit<ListUserEntry, 'password'>
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $types = useTypes()

const isEdit = computed(() => {
  return Boolean(props.data)
})

// only a super user hands out the flag, and not to themselves, as the backend refuses taking it from oneself
const { user: currentUser } = useUser()
const canGrantSuper = computed(() => {
  return (
    currentUser.value.isSuper && props.data?.id !== currentUser.value.userId
  )
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const permissionGroups = computed(() => {
  return $types.types.value.permissionGroups
})

// a new user starts as an attendee, not in the first group of the list, which is admin; 0 until the groups arrived
const attendeeGroupId = () => {
  return (
    permissionGroups.value.find(
      (group) => group.name === ATTENDEE_PERMISSION_GROUP_NAME,
    )?.id ?? 0
  )
}

// A user the organizers create is meant to log in right away, not to wait for an approval of their own
const model = ref<CreateUserBodySchema>({
  username: '',
  password: '',
  permissionGroupId: attendeeGroupId(),
  status: UserStatus.ACTIVE,
  mustChangePassword: true,
  isSuper: false,
})

const resetForm = () => {
  model.value = {
    username: '',
    password: '',
    permissionGroupId: attendeeGroupId(),
    status: UserStatus.ACTIVE,
    mustChangePassword: true,
    isSuper: false,
  }
}

const $users = useUsers()
// add
const onSave = async () => {
  const response = await $users.apiCreate(model.value)
  if (response) {
    $emit('save', {
      ...model.value,
      id: response.id,
    })
    resetForm()
    dialogClose()
  }
}

// Edit
useFillOnOpen(props, async (newModelData) => {
  if (newModelData) {
    const newModel: CreateUserBodySchema = {
      username: newModelData.username,
      password: '',
      permissionGroupId: newModelData.permissionGroupId,
      status: newModelData.status,
      mustChangePassword: newModelData.mustChangePassword,
      isSuper: newModelData.isSuper,
    }
    model.value = newModel
  } else {
    resetForm()
  }
})

// the values the form was loaded with, which the backend compares with the user's current ones
const onEdit = async () => {
  const { data } = props
  if (!data) {
    return
  }
  const result = await $users.apiUpdate(data.id, {
    ...model.value,
    loaded: {
      status: data.status,
      permissionGroupId: data.permissionGroupId,
      mustChangePassword: data.mustChangePassword,
      isSuper: data.isSuper,
    },
  })
  if (result === 'failed') {
    return
  }
  // a user changed meanwhile reloads the list as well, and the form would still save the old state
  $emit('edit', {
    ...model.value,
    id: data.id,
  })
  resetForm()
  dialogClose()
}

// an empty password keeps the old one while editing
const passwordFieldRules = computed(() => {
  const ruleLength = ruleMinLength(PASSWORD_MIN_LENGTH)
  return isEdit.value ? [ruleLength] : [ruleRequire, ruleLength]
})

watch(permissionGroups, () => {
  if (!isEdit.value && model.value.permissionGroupId === 0) {
    model.value.permissionGroupId = attendeeGroupId()
  }
})

const $i18n = useI18n()
const statusOptions = computed(() => {
  return $types.types.value.userStatus.map((status) => ({
    id: status,
    name: $i18n.t(`pages.users.status.${status}`),
  }))
})
</script>
