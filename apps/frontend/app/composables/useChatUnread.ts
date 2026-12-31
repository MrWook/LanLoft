import { onMounted, onScopeDispose, readonly, watch } from 'vue'
import type { ChatConversationsPayload } from '@repo/shared/src/api/general/chat/chat.schema'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'

const refetchDelayMs = 1000

// The shared count of unread chat messages, which the chat page keeps up to date while a conversation is read.
export const useChatUnreadState = () => useState<number>('chatUnread', () => 0)

// The number of unread chat messages, for the badge of the chat entry. Only a user who may open the chat asks, since the
// route answers nobody else.
export default function useChatUnread() {
  const $permissions = usePermissions()
  const count = useChatUnreadState()

  const refresh = async () => {
    if (!$permissions.checkPermissionByRouteName('chatList')) {
      return
    }
    const response = await useApiCall<ChatConversationsPayload>(
      '/general/chat',
      {},
    )
    // A failed request keeps the last count instead of claiming that nothing is unread.
    if (response) {
      count.value = response.conversations.reduce(
        (sum, { unreadCount }) => sum + unreadCount,
        0,
      )
    }
  }

  // The events carry no count, so a burst of them asks once. The first load runs in the browser only, as the server
  // would throw the answer away.
  onMounted(() => {
    const { $liveUpdates } = useNuxtApp()
    let timer: ReturnType<typeof setTimeout> | undefined
    const refetchSoon = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void refresh()
      }, refetchDelayMs)
    }
    void refresh()
    watch(
      () => $permissions.checkPermissionByRouteName('chatList'),
      () => {
        void refresh()
      },
    )
    const unsubscribe = $liveUpdates.onChat((event) => {
      if (
        event.kind === 'message.created' ||
        event.kind === 'conversation.changed'
      ) {
        refetchSoon()
      }
    })
    onScopeDispose(() => {
      unsubscribe()
      clearTimeout(timer)
    })
  })

  return { count: readonly(count) }
}
