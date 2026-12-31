<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.users.dialog.header')"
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
import { ruleRequire } from '~/utils/formRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useTypes from '~/composables/useTypes'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useUsers from '~/composables/pages/admin/useUsers'

export interface EditData {
  id: number
  username: string
  permissionGroupId: number
  status: number
  isSuper: boolean
}

export interface ModelEdit {
  id: number
  username: string
  password: string
  permissionGroupId: number | null
  status: number
}

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: Omit<ModelEdit, 'password'>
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

const model = ref<Omit<ModelEdit, 'id'>>({
  username: '',
  password: '',
  permissionGroupId: null,
  status: 0,
})

const resetForm = () => {
  model.value = {
    username: '',
    password: '',
    permissionGroupId: null,
    status: $types.types.value.userStatus?.[0].id,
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
  async (newModelData: EditData) => {
    if (newModelData) {
      const newModel: Omit<ModelEdit, 'id'> = {
        username: newModelData.username,
        password: '',
        permissionGroupId: newModelData.permissionGroupId,
        status: newModelData.status,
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
  const success = await $users.apiCreate(props.data!.id, model.value)

  if (success) {
    $emit('edit', {
      ...model.value,
      id: props.data!.id,
    })
    resetForm()
    dialogClose()
  }
}

const passwordFieldRules = computed(() => {
  return isEdit.value ? [] : [ruleRequire]
})

const permissionGroups = computed(() => {
  return $types.types.value.permissionGroups || []
})

const statusOptions = computed(() => {
  return $types.types.value.userStatus || []
})
</script>
