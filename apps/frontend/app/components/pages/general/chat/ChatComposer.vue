<template>
  <form
    class="chat-composer"
    data-testid="chat-composer"
    @submit.prevent="submit"
  >
    <div
      v-if="replyTo"
      class="chat-composer-reply"
      data-testid="chat-composer-reply"
    >
      <span class="chat-composer-reply-text">
        {{ $t('pages.chat.replyingTo', { name: replyTo.authorNickname }) }}
        <span class="text-medium-emphasis">{{ replyFirstLine }}</span>
      </span>
      <VSwitch
        v-model="isPinging"
        :label="$t('pages.chat.pingReplied')"
        density="compact"
        hide-details
        color="primary"
        class="chat-composer-ping flex-grow-0"
      />
      <VBtn
        icon
        size="x-small"
        variant="text"
        :aria-label="$t('pages.chat.cancelReply')"
        @click="emit('cancelReply')"
      >
        <VIcon :icon="mdiClose" />
      </VBtn>
    </div>

    <div class="chat-composer-toolbar">
      <VBtn
        v-for="format in FORMATS"
        :key="format.key"
        icon
        size="small"
        variant="text"
        :aria-label="$t(`pages.chat.${format.key}`)"
        :data-testid="`chat-format-${format.key}`"
        @mousedown.prevent
        @click="wrap(format.mark)"
      >
        <VIcon :icon="format.icon" />
      </VBtn>
      <VMenu v-model="isPickerOpen" :close-on-content-click="false">
        <template #activator="{ props: activator }">
          <VBtn
            v-bind="activator"
            icon
            size="small"
            variant="text"
            :aria-label="$t('pages.chat.emoji')"
            data-testid="chat-format-emoji"
            @mousedown.prevent
          >
            <VIcon :icon="mdiEmoticonOutline" />
          </VBtn>
        </template>
        <ChatEmojiPicker v-if="isPickerOpen" @pick="insertEmoji" />
      </VMenu>
    </div>

    <div class="chat-composer-field">
      <ul
        v-if="suggestions.length"
        class="chat-composer-suggestions"
        role="listbox"
        data-testid="chat-composer-suggestions"
      >
        <li
          v-for="(candidate, index) in suggestions"
          :key="candidate.id"
          role="option"
          :aria-selected="index === activeIndex"
        >
          <button
            type="button"
            class="chat-composer-suggestion"
            :class="{
              'chat-composer-suggestion--active': index === activeIndex,
            }"
            @mousedown.prevent
            @click="pick(candidate)"
          >
            <ChatOnlineDot v-if="onlineIds.has(candidate.id)" />
            {{ candidate.nickname }}
          </button>
        </li>
      </ul>

      <textarea
        ref="input"
        v-model="body"
        class="chat-composer-input"
        rows="2"
        :aria-label="$t('pages.chat.composerLabel')"
        :placeholder="$t('pages.chat.composerPlaceholder')"
        data-testid="chat-composer-input"
        @input="trackCaret"
        @keyup="trackCaret"
        @click="trackCaret"
        @keydown="onKeydown"
      />
    </div>

    <div class="chat-composer-footer">
      <span
        class="text-caption"
        :class="remaining < 0 ? 'text-error' : 'text-medium-emphasis'"
        :aria-label="$t('pages.chat.remaining', { count: remaining })"
        data-testid="chat-composer-counter"
      >
        {{ remaining }}
      </span>
      <VBtn
        type="submit"
        color="primary"
        :disabled="!canSend"
        :loading="isSending"
        :prepend-icon="mdiSend"
        data-testid="chat-composer-send"
      >
        {{ $t('pages.chat.send') }}
      </VBtn>
    </div>
  </form>
</template>

<script lang="ts" setup>
import { nextTick } from 'vue'
import {
  mdiClose,
  mdiCodeTags,
  mdiEmoticonOutline,
  mdiFormatBold,
  mdiFormatItalic,
  mdiFormatStrikethrough,
  mdiSend,
} from '@mdi/js'
import {
  CHAT_BODY_MAX_LENGTH,
  type ChatMessage,
  type ChatUser,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatEmojiPicker from '~/components/pages/general/chat/ChatEmojiPicker.vue'
import ChatOnlineDot from '~/components/pages/general/chat/ChatOnlineDot.vue'

const MAX_SUGGESTIONS = 6
// The text typed after an @ that no whitespace has ended yet, before the caret
const MENTION_PATTERN = /(^|\s)@([^\s@]*)$/

const FORMATS = [
  { key: 'bold', mark: '**', icon: mdiFormatBold },
  { key: 'italic', mark: '*', icon: mdiFormatItalic },
  { key: 'strike', mark: '~~', icon: mdiFormatStrikethrough },
  { key: 'code', mark: '`', icon: mdiCodeTags },
] as const

interface Props {
  // the people a mention can name: everyone for a chat room, the members of a chat group or direct message
  candidates: readonly ChatUser[]
  onlineIds: ReadonlySet<number>
  replyTo: ChatMessage | null
  // the open conversation, whose draft the field shows
  conversationId: number
  // A prop rather than an emit, so the composer awaits it and keeps the text until the server took the message.
  onSend: (payload: {
    body: string
    reply: { messageId: number; ping: boolean } | undefined
  }) => Promise<boolean>
}

const props = defineProps<Props>()

interface Emits {
  cancelReply: []
}

const emit = defineEmits<Emits>()

const input = ref<HTMLTextAreaElement | null>(null)
const body = ref('')
const caret = ref(0)
const activeIndex = ref(0)
const isPinging = ref(true)
const isPickerOpen = ref(false)
const isSending = ref(false)

// The unsent text of the other conversations, so a switch neither carries a draft over nor loses it.
const drafts = new Map<number, string>()
watch(
  () => props.conversationId,
  (next, previous) => {
    drafts.set(previous, body.value)
    body.value = drafts.get(next) ?? ''
    drafts.delete(next)
    caret.value = body.value.length
  },
)

const remaining = computed(() => CHAT_BODY_MAX_LENGTH - body.value.length)
const canSend = computed(() => body.value.trim() !== '' && remaining.value >= 0)
const replyFirstLine = computed(
  () => props.replyTo?.body.split('\n').at(0) ?? '',
)

const mention = computed(() =>
  MENTION_PATTERN.exec(body.value.slice(0, caret.value)),
)

const suggestions = computed(() => {
  const query = mention.value?.at(2)
  if (query === undefined) {
    return []
  }
  const lowered = query.toLowerCase()
  return props.candidates
    .filter(({ nickname }) => nickname.toLowerCase().includes(lowered))
    .slice(0, MAX_SUGGESTIONS)
})

watch(suggestions, () => {
  activeIndex.value = 0
})

const trackCaret = () => {
  caret.value = input.value?.selectionStart ?? body.value.length
}

// Sets the text and puts the caret behind the change, once Vue has written the value into the textarea
const setBody = async (
  text: string,
  nextCaret: number,
  selectionEnd = nextCaret,
) => {
  body.value = text
  caret.value = nextCaret
  await nextTick()
  input.value?.focus()
  input.value?.setSelectionRange(nextCaret, selectionEnd)
}

const insertAtSelection = async (text: string) => {
  const field = input.value
  const start = field?.selectionStart ?? body.value.length
  const end = field?.selectionEnd ?? start
  await setBody(
    body.value.slice(0, start) + text + body.value.slice(end),
    start + text.length,
  )
}

const wrap = async (mark: string) => {
  const field = input.value
  const start = field?.selectionStart ?? body.value.length
  const end = field?.selectionEnd ?? start
  await setBody(
    `${body.value.slice(0, start)}${mark}${body.value.slice(start, end)}${mark}${body.value.slice(end)}`,
    start + mark.length,
    end + mark.length,
  )
}

const insertEmoji = async (emoji: string) => {
  isPickerOpen.value = false
  await insertAtSelection(emoji)
}

const pick = async (candidate: ChatUser) => {
  const match = mention.value
  if (!match) {
    return
  }
  const typed = match[0].length - match[1].length
  const start = caret.value - typed
  const insertion = `<@${candidate.id}> `
  await setBody(
    body.value.slice(0, start) + insertion + body.value.slice(caret.value),
    start + insertion.length,
  )
}

const submit = async () => {
  if (!canSend.value || isSending.value) {
    return
  }
  const { conversationId } = props
  const text = body.value
  const reply = props.replyTo
    ? { messageId: props.replyTo.id, ping: isPinging.value }
    : undefined
  isSending.value = true
  try {
    const isSent = await props.onSend({ body: text, reply })
    // A failed send keeps the text to try again.
    if (!isSent) {
      return
    }
    // Only the sent text leaves the field or the draft of the conversation that was left meanwhile, so what was typed
    // behind it stays. A text changed in front of it is kept whole, as it is no longer the sent one plus more.
    if (props.conversationId === conversationId) {
      if (body.value.startsWith(text)) {
        body.value = body.value.slice(text.length)
        caret.value = Math.max(0, caret.value - text.length)
      }
    } else {
      const draft = drafts.get(conversationId)
      if (draft?.startsWith(text)) {
        drafts.set(conversationId, draft.slice(text.length))
      }
    }
  } finally {
    isSending.value = false
  }
}

const onKeydown = (event: KeyboardEvent) => {
  const list = suggestions.value
  if (list.length > 0) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      activeIndex.value = (activeIndex.value + step + list.length) % list.length
      return
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      const candidate = list.at(activeIndex.value)
      if (candidate) {
        event.preventDefault()
        pick(candidate).catch((error: unknown) => {
          console.error(error)
        })
        return
      }
    }
  }
  // Shift+Enter breaks the line, and the Enter that confirms an input method's text is not a send
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    submit().catch((error: unknown) => {
      console.error(error)
    })
  }
}
</script>

<style scoped>
.chat-composer {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px 12px;
  border-top: var(--arena-seam);
}

.chat-composer-reply {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 4px 4px 12px;
  border: var(--arena-seam);
  border-radius: var(--arena-radius);
  background: rgb(var(--v-theme-surface-bright));
}

.chat-composer-reply-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-composer-toolbar,
.chat-composer-footer {
  display: flex;
  align-items: center;
  gap: 4px;
}

.chat-composer-toolbar {
  color: rgb(var(--v-theme-dim));
}

.chat-composer-footer {
  justify-content: space-between;
}

.chat-composer-field {
  position: relative;
}

.chat-composer-input {
  display: block;
  width: 100%;
  padding: 10px 12px;
  border: var(--arena-seam);
  border-radius: var(--arena-radius);
  background: rgb(var(--v-theme-background));
  color: inherit;
  font: inherit;
  resize: vertical;
}

.chat-composer-input:hover {
  border-color: rgb(var(--v-theme-dim));
}

.chat-composer-input:focus-visible {
  border-color: rgb(var(--v-theme-primary));
  outline: 1px solid rgb(var(--v-theme-primary));
  outline-offset: 0;
}

.chat-composer-suggestions {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 0;
  z-index: 5;
  min-width: 220px;
  margin: 0;
  padding: 4px 0;
  border: var(--arena-seam);
  border-radius: var(--arena-radius);
  background: rgb(var(--v-theme-surface-bright));
  box-shadow: 0 16px 48px rgb(0 0 0 / 55%);
  list-style: none;
}

.chat-composer-suggestion {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 12px;
  border: 0;
  background: none;
  text-align: left;
}

.chat-composer-suggestion--active,
.chat-composer-suggestion:hover {
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
}
</style>
