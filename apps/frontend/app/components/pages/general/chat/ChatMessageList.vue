<template>
  <div
    ref="scroller"
    class="chat-message-list"
    role="log"
    :aria-label="$t('pages.chat.header')"
    data-testid="chat-message-list"
  >
    <div ref="top" class="chat-sentinel" aria-hidden="true" />
    <div class="chat-message-list-spacer" />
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
    <template v-for="(message, index) in messages" :key="message.id">
      <div
        v-if="isNewDay(index)"
        class="chat-day-divider text-caption"
        role="separator"
        data-testid="chat-day-divider"
      >
        <span>{{ dayLabel(message.createdAt) }}</span>
      </div>
      <ChatMessage
        :message="message"
        :previous="isNewDay(index) ? undefined : previousOf(index)"
        :viewer-id="viewerId"
        :is-blocked="blockedIds.has(message.authorId)"
        :can-write="canWrite"
        :can-moderate="canModerate"
        :can-block="canBlock"
        :can-pin="canPin"
        :is-pinned="pinnedIds.has(message.id)"
        :is-highlighted="message.id === focusId"
        :is-room="isRoom"
        :is-read-only="isReadOnly"
        :nickname-of="nicknameOf"
        @react="(emoji) => emit('react', message.id, emoji)"
        @reply="(entry) => emit('reply', entry)"
        @edit="(id, body) => emit('edit', id, body)"
        @remove="(entry) => emit('remove', entry)"
        @block="(userId) => emit('block', userId)"
        @jump="(id) => emit('jump', id)"
        @pin="(id) => emit('pin', id)"
        @unpin="(id) => emit('unpin', id)"
      />
    </template>
    <div ref="bottom" class="chat-sentinel" aria-hidden="true" />
  </div>
</template>

<script lang="ts" setup>
import { useIntersectionObserver } from '@vueuse/core'
import { format, subDays } from 'date-fns'
import { nextTick, onMounted, watch } from 'vue'
import type { ChatMessage as ChatMessageEntry } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatMessage from '~/components/pages/general/chat/ChatMessage.vue'
import useTimeZone from '~/composables/useTimeZone'
import pollInterval from '~/utils/pollInterval'

interface Props {
  conversationId: number
  messages: readonly ChatMessageEntry[]
  hasOlder: boolean
  loadOlder: () => Promise<void>
  hasNewer: boolean
  loadNewer: () => Promise<void>
  viewerId: number | null
  blockedIds: ReadonlySet<number>
  canWrite: boolean
  canModerate: boolean
  canBlock: boolean
  canPin: boolean
  pinnedIds: ReadonlySet<number>
  // the message that a pin or a search hit jumped to: the list scrolls to it once it is loaded and marks it
  focusId: number | null
  isRoom: boolean
  isReadOnly?: boolean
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
  pin: [messageId: number]
  unpin: [messageId: number]
}

const emit = defineEmits<Emits>()
const $i18n = useI18n()

const scroller = ref<HTMLElement | null>(null)
const top = ref<HTMLElement | null>(null)
const bottom = ref<HTMLElement | null>(null)
const isLoadingOlder = ref(false)
const isLoadingNewer = ref(false)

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

// The message to scroll to, until the list did: it may not be loaded yet when the page names it
// whether the window ended before the newest message when the messages last changed
let hadNewer = props.hasNewer
const focus: { pendingId: number | null } = { pendingId: null }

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

// The window of a jump ends before the newest message, so the reader's scrolling to its bottom loads the next page.
const fetchNewer = async () => {
  if (isLoadingNewer.value || !props.hasNewer) {
    return
  }
  isLoadingNewer.value = true
  try {
    await props.loadNewer()
  } finally {
    isLoadingNewer.value = false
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
    if (view.isAtBottom) {
      void fetchNewer()
    }
  },
  { root: scroller },
)

const scrollToMessage = async (id: number) => {
  await nextTick()
  const target = scroller.value?.querySelector(`[data-message-id="${id}"]`)
  if (target instanceof HTMLElement) {
    target.scrollIntoView({ block: 'center' })
    target.focus()
  }
}

watch(
  () => props.focusId,
  async (id) => {
    focus.pendingId = id
    if (id !== null && props.messages.some((message) => message.id === id)) {
      focus.pendingId = null
      await scrollToMessage(id)
    }
  },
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
    // a page appended below the window of a jump doesn't pull the reader down to its end
    const wasNewer = hadNewer
    hadNewer = props.hasNewer
    // The newest page that replaced the window of a jump (an own message was sent) holds none of the old messages.
    const firstBefore = previous.at(0)
    const isReplaced =
      firstBefore !== undefined &&
      !props.hasNewer &&
      !messages.some(({ id }) => id === firstBefore.id)
    // a jump to a message goes before the rules for the bottom and for older pages
    const focusedId = focus.pendingId
    if (focusedId !== null && messages.some(({ id }) => id === focusedId)) {
      focus.pendingId = null
      isFreshConversation = false
      await scrollToMessage(focusedId)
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
    } else if (
      isFreshConversation ||
      isReplaced ||
      (before.wasAtBottom && !wasNewer)
    ) {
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
    if (view.isAtBottom && props.hasNewer) {
      void fetchNewer()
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

const { inTimeZone } = useTimeZone()
const dayKey = (date: Date) =>
  format(date, 'yyyy-MM-dd', { in: inTimeZone.value })

// The divider says today and yesterday in words, so the clock moves them on at midnight
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const todayKey = computed(() => dayKey(now.value))
const yesterdayKey = computed(() =>
  dayKey(subDays(now.value, 1, { in: inTimeZone.value })),
)

const dayKeys = computed(() =>
  props.messages.map((message) => dayKey(new Date(message.createdAt))),
)

// The first loaded message gets a divider too, as the reader can't tell which day the page of older messages ends on
const isNewDay = (index: number) =>
  index === 0 || dayKeys.value.at(index) !== dayKeys.value.at(index - 1)

const dayLabel = (createdAt: string) => {
  const date = new Date(createdAt)
  const key = dayKey(date)
  if (key === todayKey.value) {
    return $i18n.t('pages.chat.today')
  }
  if (key === yesterdayKey.value) {
    return $i18n.t('pages.chat.yesterday')
  }
  return $i18n.d(date, 'dayHeading')
}

defineExpose({ scrollToMessage })
</script>

<style scoped>
/* a column, so a short conversation sits at the bottom next to the composer */
.chat-message-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 0 12px;
}

.chat-message-list > * {
  flex-shrink: 0;
}

.chat-message-list-spacer {
  flex-grow: 1;
}

.chat-day-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 16px 16px 0;
  color: rgb(var(--v-theme-dim));
}

.chat-day-divider::before,
.chat-day-divider::after {
  flex: 1;
  border-top: var(--arena-seam);
  content: '';
}

.chat-sentinel {
  height: 1px;
}
</style>
