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
            :rules="[ruleRequire]"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.password"
            name="password"
            :label="$t('pages.users.dialog.password')"
            autocomplete="new-password"
            :rules="passwordFieldRules"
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
        <VCol v-if="!isSuper" cols="12">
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
        <VCol v-if="!isSuper" cols="12">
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
import { ruleMinLength, ruleRequire } from '~/utils/formRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useTypes from '~/composables/useTypes'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useUsers from '~/composables/pages/admin/useUsers'
import { type ListUserEntry } from '@repo/shared/src/api/admin/users/listUser.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  type CreateUserBodySchema,
  PASSWORD_MIN_LENGTH,
} from '@repo/shared/src/api/admin/users/createUser.schema'

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: Omit<ListUserEntry, 'password'>
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $types = useTypes()

const isSuper = ref(false)
const isEdit = computed(() => {
  return Boolean(props.data)
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const model = ref<CreateUserBodySchema>({
  username: '',
  password: '',
  permissionGroupId: 1,
  status: UserStatus.REGISTERED,
  mustChangePassword: true,
})

const resetForm = () => {
  model.value = {
    username: '',
    password: '',
    permissionGroupId: 1,
    status: UserStatus.REGISTERED,
    mustChangePassword: true,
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
watch(
  () => props.data!,
  async (newModelData: ListUserEntry) => {
    if (newModelData) {
      const newModel: CreateUserBodySchema = {
        username: newModelData.username,
        password: '',
        permissionGroupId: newModelData.permissionGroupId,
        status: newModelData.status,
        mustChangePassword: newModelData.mustChangePassword,
      }
      isSuper.value = newModelData.isSuper
      model.value = newModel
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  const success = await $users.apiUpdate(props.data!.id, model.value)

  if (success) {
    $emit('edit', {
      ...model.value,
      id: props.data!.id,
    })
    resetForm()
    dialogClose()
  }
}

// an empty password keeps the old one while editing
const passwordFieldRules = computed(() => {
  const ruleLength = ruleMinLength(PASSWORD_MIN_LENGTH)
  return isEdit.value ? [ruleLength] : [ruleRequire, ruleLength]
})

const permissionGroups = computed(() => {
  return $types.types.value.permissionGroups || []
})

const $i18n = useI18n()
const statusOptions = computed(() => {
  return ($types.types.value.userStatus || []).map((status) => ({
    id: status,
    name: $i18n.t(`pages.users.status.${status}`),
  }))
})
</script>
