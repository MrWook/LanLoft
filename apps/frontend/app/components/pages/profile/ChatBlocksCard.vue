<template>
  <LayoutWidget
    v-if="isAllowed"
    :title="$t('pages.profile.chatBlocks.title')"
    :enable-header="true"
    :enable-content="true"
    data-testid="profile-chat-blocks"
  >
    <template #widget-content>
      <p class="mb-2">{{ $t('pages.profile.chatBlocks.hint') }}</p>
      <p v-if="isLoadFailed" class="text-medium-emphasis">
        {{ $t('fetch.loadFailed') }}
      </p>
      <p
        v-else-if="blocked.length === 0"
        class="text-medium-emphasis"
        data-testid="profile-chat-blocks-none"
      >
        {{ $t('pages.profile.chatBlocks.none') }}
      </p>
      <VList v-else density="compact">
        <VListItem
          v-for="user in blocked"
          :key="user.id"
          :title="user.nickname"
        >
          <template #append>
            <VBtn
              variant="text"
              :disabled="unblocking === user.id"
              :aria-label="$t('pages.profile.chatBlocks.unblock')"
              data-testid="profile-chat-blocks-unblock"
              @click="unblock(user)"
            >
              {{ $t('pages.profile.chatBlocks.unblock') }}
            </VBtn>
          </template>
        </VListItem>
      </VList>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import type { ChatUser } from '@repo/shared/src/api/general/chat/chat.schema'
import useApiCall from '~/composables/utils/useApiCall'
import { useChatUnreadState } from '~/composables/useChatUnread'
import usePermissions from '~/composables/usePermissions'

const API_PATH = '/profile/chat-blocks'

const $permissions = usePermissions()
const isAllowed = computed(() => {
  return $permissions.checkPermissionByRouteName('chatBlocks')
})

const blocked = ref<ChatUser[]>([])
const isLoadFailed = ref(false)
// The menu badge counts the created messages itself and leaves out the blocked authors like the server does.
const unreadState = useChatUnreadState()
watch(blocked, (list) => {
  unreadState.value.blockedIds = list.map(({ id }) => id)
})
// The profile page does not follow the chat live, so the list is read once when the card opens and then changed here.
const load = async () => {
  const response = await useApiCall<ChatUser[]>(API_PATH, {})
  isLoadFailed.value = response === null
  if (response) {
    blocked.value = response
  }
}

// The id whose request is on its way, so a second click does not send it twice.
const unblocking = ref<number | null>(null)
const unblock = async (user: ChatUser) => {
  unblocking.value = user.id
  try {
    const isUnblocked = await useApiCall<true>(`${API_PATH}/${user.id}`, {
      method: 'delete',
    })
    if (isUnblocked) {
      blocked.value = blocked.value.filter(({ id }) => id !== user.id)
      // The unblocked author's unread messages count again, which the badge can't know, so it asks the server.
      unreadState.value.refreshRequests += 1
    }
  } finally {
    unblocking.value = null
  }
}

watch(
  isAllowed,
  (isAllowedNow) => {
    if (isAllowedNow) {
      load().catch((error: unknown) => {
        console.error(error)
      })
    }
  },
  { immediate: true },
)
</script>
