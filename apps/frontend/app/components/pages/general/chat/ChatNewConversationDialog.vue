<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.chat.newDirect')"
    :btn-primary-show="false"
    :max-width="480"
  >
    <VTextField
      v-model="search"
      :label="$t('pages.chat.searchUsers')"
      autofocus
      clearable
      hide-details
      class="mb-2"
      data-testid="chat-new-search"
    />
    <ul class="chat-new-list">
      <li v-for="candidate in shownUsers" :key="candidate.id">
        <button
          type="button"
          class="chat-new-user"
          :data-testid="`chat-new-user-${candidate.id}`"
          @click="onPick(candidate.id)"
        >
          <ChatOnlineDot v-if="onlineIds.has(candidate.id)" />
          {{ candidate.nickname }}
        </button>
      </li>
    </ul>
    <p v-if="shownUsers.length === 0" class="text-medium-emphasis">
      {{ $t('pages.chat.noUsers') }}
    </p>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import type { ChatUser } from '@repo/shared/src/api/general/chat/chat.schema'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import ChatOnlineDot from '~/components/pages/general/chat/ChatOnlineDot.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface Props {
  modelValue: boolean
  users: readonly ChatUser[]
  onlineIds: ReadonlySet<number>
}

const props = defineProps<Props>()

interface Emits {
  'update:modelValue': [isOpen: boolean]
  'pick': [userId: number]
}

const emit = defineEmits<Emits>()
const isDialogOpen = useModelWrapper<boolean>(props)

const search = ref<string | null>('')

const shownUsers = computed(() => {
  const query = (search.value ?? '').trim().toLowerCase()
  return props.users.filter(({ nickname }) =>
    nickname.toLowerCase().includes(query),
  )
})

watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    search.value = ''
  }
})

const onPick = (userId: number) => {
  isDialogOpen.value = false
  emit('pick', userId)
}
</script>

<style scoped>
.chat-new-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.chat-new-user {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px;
  border: 0;
  background: none;
  text-align: left;
}

.chat-new-user:hover {
  background: rgba(var(--v-theme-primary), 0.12);
}
</style>
