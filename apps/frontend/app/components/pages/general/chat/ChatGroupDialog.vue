<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.chat.newGroup')"
    :edit-title="$t('pages.chat.editGroup')"
    :is-edit="conversation !== null"
    :primary-text="
      conversation ? $t('pages.chat.save') : $t('pages.chat.create')
    "
    :is-primary-disabled="
      !name.trim() || memberIds.length > CHAT_GROUP_MEMBER_LIMIT
    "
    :on-save="onSubmit"
    :on-edit="onSubmit"
  >
    <VTextField
      v-model="name"
      :label="$t('pages.chat.groupName')"
      :counter="CHAT_NAME_MAX_LENGTH"
      :maxlength="CHAT_NAME_MAX_LENGTH"
      class="mb-2"
      data-testid="chat-group-name"
    />
    <!-- the viewer is a member of their own group without being picked -->
    <VAutocomplete
      v-model="memberIds"
      :label="$t('pages.chat.groupMembers')"
      :items="users"
      item-title="nickname"
      item-value="id"
      :counter="CHAT_GROUP_MEMBER_LIMIT"
      multiple
      chips
      closable-chips
      data-testid="chat-group-members"
    />
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import {
  CHAT_GROUP_MEMBER_LIMIT,
  CHAT_NAME_MAX_LENGTH,
  type ChatConversation,
  type ChatUser,
} from '@repo/shared/src/api/general/chat/chat.schema'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface Props {
  modelValue: boolean
  users: readonly ChatUser[]
  // the chat group to edit, null creates one
  conversation: ChatConversation | null
  submit: (name: string, memberIds: readonly number[]) => Promise<void>
}

const props = defineProps<Props>()
defineEmits<{ 'update:modelValue': [isOpen: boolean] }>()
const isDialogOpen = useModelWrapper<boolean>(props)

const name = ref('')
const memberIds = ref<number[]>([])

watch(isDialogOpen, (isOpen) => {
  if (!isOpen) {
    return
  }
  name.value = props.conversation?.name ?? ''
  // the users list leaves out the viewer, who is always a member
  memberIds.value = (props.conversation?.memberIds ?? []).filter((id) =>
    props.users.some((user) => user.id === id),
  )
})

const onSubmit = async () => {
  const trimmed = name.value.trim()
  if (!trimmed) {
    return
  }
  await props.submit(trimmed, memberIds.value)
  isDialogOpen.value = false
}
</script>
