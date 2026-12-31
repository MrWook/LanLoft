<template>
  <div
    ref="scroller"
    class="chat-message-list"
    role="log"
    :aria-label="$t('pages.chat.header')"
    data-testid="chat-message-list"
  >
    <div ref="top" class="chat-sentinel" aria-hidden="true" />
    <p v-if="isLoadingOlder" class="text-center text-medium-emphasis">
      {{ $t('pages.chat.loadingOlder') }}
    </p>
    <p
      v-if="messages.length === 0 && !hasOlder"
      class="text-center text-medium-emphasis pa-4"
      data-testid="chat-message-list-empty"
    >
      {{ $t('pages.chat.noMessages') }}
    </p>
    <ChatMessage
      v-for="(message, index) in messages"
      :key="message.id"
      :message="message"
      :previous="previousOf(index)"
      :viewer-id="viewerId"
      :is-blocked="blockedIds.has(message.authorId)"
      :can-write="canWrite"
      :can-moderate="canModerate"
      :can-block="canBlock"
      :is-room="isRoom"
      :nickname-of="nicknameOf"
      @react="(emoji) => emit('react', message.id, emoji)"
      @reply="(entry) => emit('reply', entry)"
      @edit="(id, body) => emit('edit', id, body)"
      @remove="(entry) => emit('remove', entry)"
      @block="(userId) => emit('block', userId)"
      @jump="(id) => emit('jump', id)"
    />
    <div ref="bottom" class="chat-sentinel" aria-hidden="true" />
  </div>
</template>

<script lang="ts" setup>
import { useIntersectionObserver } from '@vueuse/core'
import { nextTick, onMounted, watch } from 'vue'
import type { ChatMessage as ChatMessageEntry } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessage from '~/components/pages/general/chat/ChatMessage.vue'

interface Props {
  conversationId: number
  messages: readonly ChatMessageEntry[]
  hasOlder: boolean
  loadOlder: () => Promise<void>
  viewerId: number | null
  blockedIds: ReadonlySet<number>
  canWrite: boolean
  canModerate: boolean
  canBlock: boolean
  isRoom: boolean
  nicknameOf: (userId: number) => string | undefined
}

const props = defineProps<Props>()

interface Emits {
  atBottom: [isAtBottom: boolean]
  react: [messageId: number, emoji: string]
  reply: [message: ChatMessageEntry]
  edit: [id: number, body: string]
  remove: [message: ChatMessageEntry]
  block: [userId: number]
  jump: [messageId: number]
}

const emit = defineEmits<Emits>()

const scroller = ref<HTMLElement | null>(null)
const top = ref<HTMLElement | null>(null)
const bottom = ref<HTMLElement | null>(null)
const isLoadingOlder = ref(false)

// what the observers last saw, kept out of the reactive state since nothing renders it
const view = { isAtBottom: true, isTopVisible: false }

// Every conversation opens at its newest message
let isFreshConversation = true
watch(
  () => props.conversationId,
  () => {
    isFreshConversation = true
  },
)

// The observer reports only a change, and a bottom that was in view before the scroll stays in view after it, so the
// list says itself that it put the reader at the bottom: the page marks the conversation read with it.
const scrollToBottom = () => {
  const element = scroller.value
  if (element) {
    element.scrollTop = element.scrollHeight
    view.isAtBottom = true
    emit('atBottom', true)
  }
}

const fetchOlder = async () => {
  if (isLoadingOlder.value || !props.hasOlder) {
    return
  }
  isLoadingOlder.value = true
  try {
    await props.loadOlder()
  } finally {
    isLoadingOlder.value = false
  }
}

useIntersectionObserver(
  top,
  (entries) => {
    view.isTopVisible = entries.at(0)?.isIntersecting ?? false
    if (view.isTopVisible) {
      void fetchOlder()
    }
  },
  { root: scroller },
)

useIntersectionObserver(
  bottom,
  (entries) => {
    view.isAtBottom = entries.at(0)?.isIntersecting ?? false
    emit('atBottom', view.isAtBottom)
  },
  { root: scroller },
)

// What the list looked like before the messages changed, to keep the reader where they were: a page of older messages
// pushes the content down and a new message follows only a reader who is at the bottom.
const before = { height: 0, top: 0, wasAtBottom: true }

watch(
  () => props.messages,
  () => {
    before.height = scroller.value?.scrollHeight ?? 0
    before.top = scroller.value?.scrollTop ?? 0
    before.wasAtBottom = view.isAtBottom
  },
  { flush: 'pre' },
)

watch(
  () => props.messages,
  async (messages, previous) => {
    const element = scroller.value
    if (!element) {
      return
    }
    const first = messages.at(0)
    const previousFirst = previous.at(0)
    const isPrepended =
      !isFreshConversation &&
      first !== undefined &&
      previousFirst !== undefined &&
      first.id < previousFirst.id
    if (isPrepended) {
      element.scrollTop = before.top + (element.scrollHeight - before.height)
    } else if (isFreshConversation || before.wasAtBottom) {
      await nextTick()
      scrollToBottom()
      if (messages.length > 0) {
        isFreshConversation = false
      }
    }
    // a page too short to push the top sentinel out of view would leave the observer with nothing to report
    if (view.isTopVisible && props.hasOlder) {
      void fetchOlder()
    }
  },
  { flush: 'post' },
)

// The page may have its messages before the list mounts, and the watcher above sees only a change.
onMounted(() => {
  scrollToBottom()
  if (props.messages.length > 0) {
    isFreshConversation = false
  }
})

// at(-1) would wrap around to the newest message for the first one
const previousOf = (index: number) =>
  index === 0 ? undefined : props.messages.at(index - 1)

const scrollToMessage = async (id: number) => {
  await nextTick()
  const target = scroller.value?.querySelector(`[data-message-id="${id}"]`)
  if (target instanceof HTMLElement) {
    target.scrollIntoView({ block: 'center' })
    target.focus()
  }
}

defineExpose({ scrollToMessage })
</script>

<style scoped>
.chat-message-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 0 12px;
}

.chat-sentinel {
  height: 1px;
}
</style>
