<template>
  <article
    class="chat-message"
    :class="{
      'chat-message--first': hasHeader,
      'chat-message--mentioned': isMentioned,
      'chat-message--highlighted': isHighlighted,
    }"
    :data-message-id="message.id"
    tabindex="0"
    data-testid="chat-message"
  >
    <header
      v-if="hasHeader"
      class="chat-message-header"
      data-testid="chat-message-header"
    >
      <strong>{{ authorName }}</strong>
      <time
        :datetime="message.createdAt"
        :title="$d(new Date(message.createdAt), 'dateDayTime')"
        class="text-caption text-medium-emphasis"
      >
        {{ $d(new Date(message.createdAt), 'time') }}
      </time>
    </header>

    <button
      v-if="message.replyTo"
      type="button"
      class="chat-message-quote"
      data-testid="chat-message-quote"
      @click="emit('jump', message.replyTo.messageId)"
    >
      <strong>{{ replyAuthorName }}</strong>
      <span class="text-medium-emphasis">
        {{ message.replyTo.firstLine ?? $t('pages.chat.originalDeleted') }}
      </span>
    </button>

    <p
      v-if="message.deletedAt"
      class="text-medium-emphasis font-italic"
      data-testid="chat-message-deleted"
    >
      {{ $t('pages.chat.messageDeleted') }}
    </p>

    <p
      v-else-if="isCollapsed"
      class="text-medium-emphasis"
      data-testid="chat-message-blocked"
    >
      {{ $t('pages.chat.blockedMessage') }}
      <button
        type="button"
        class="chat-message-reveal"
        data-testid="chat-message-reveal"
        @click="isRevealed = true"
      >
        {{ $t('pages.chat.show') }}
      </button>
    </p>

    <template v-else>
      <form
        v-if="isEditing"
        class="chat-message-edit"
        @submit.prevent="saveEdit"
      >
        <VTextarea
          v-model="draft"
          auto-grow
          rows="1"
          hide-details
          density="compact"
          :label="$t('pages.chat.composerLabel')"
          :counter="CHAT_BODY_MAX_LENGTH"
          data-testid="chat-message-edit-input"
          @keydown.enter.exact.prevent="saveEdit"
          @keydown.esc="isEditing = false"
        />
        <div class="chat-message-edit-actions">
          <VBtn size="small" variant="text" @click="isEditing = false">
            {{ $t('pages.chat.cancel') }}
          </VBtn>
          <VBtn
            size="small"
            color="primary"
            :disabled="!draft.trim()"
            data-testid="chat-message-edit-save"
            @click="saveEdit"
          >
            {{ $t('pages.chat.save') }}
          </VBtn>
        </div>
      </form>
      <!-- markdownFactory escapes raw html and runs the result through xss -->
      <!-- eslint-disable vue/no-v-html -->
      <div
        v-else
        class="chat-message-body markdown-view"
        data-testid="chat-message-body"
        v-html="html"
      />
      <!-- eslint-enable vue/no-v-html -->
      <span
        v-if="message.editedAt && !isEditing"
        class="text-caption text-medium-emphasis"
      >
        {{ $t('pages.chat.edited') }}
      </span>

      <ChatReactions
        :reactions="message.reactions"
        :viewer-id="viewerId"
        :can-write="canWrite"
        :nickname-of="nicknameOf"
        @toggle="(emoji) => emit('react', emoji)"
      />
    </template>

    <div
      v-if="hasActions && !isEditing"
      class="chat-message-actions"
      data-testid="chat-message-actions"
    >
      <VMenu
        v-if="canWrite"
        v-model="isPickerOpen"
        :close-on-content-click="false"
      >
        <template #activator="{ props: activator }">
          <VBtn
            v-bind="activator"
            size="x-small"
            variant="text"
            icon
            :aria-label="$t('pages.chat.react')"
            data-testid="chat-message-react"
          >
            <VIcon :icon="mdiEmoticonOutline" />
          </VBtn>
        </template>
        <!-- rendered once the menu opens, so a long list builds no picker for every message -->
        <ChatEmojiPicker v-if="isPickerOpen" @pick="pickEmoji" />
      </VMenu>
      <VBtn
        v-if="canWrite && (!isReadOnly || canModerate)"
        size="x-small"
        variant="text"
        icon
        :aria-label="$t('pages.chat.reply')"
        data-testid="chat-message-reply"
        @click="emit('reply', message)"
      >
        <VIcon :icon="mdiReply" />
      </VBtn>
      <VBtn
        v-if="isOwn && canWrite"
        size="x-small"
        variant="text"
        icon
        :aria-label="$t('pages.chat.edit')"
        data-testid="chat-message-edit"
        @click="startEdit"
      >
        <VIcon :icon="mdiPencil" />
      </VBtn>
      <VBtn
        v-if="canDelete"
        size="x-small"
        variant="text"
        icon
        :aria-label="$t('pages.chat.delete')"
        data-testid="chat-message-delete"
        @click="emit('remove', message)"
      >
        <VIcon :icon="mdiDelete" />
      </VBtn>
      <VBtn
        v-if="canPin"
        size="x-small"
        variant="text"
        icon
        :aria-label="isPinned ? $t('pages.chat.unpin') : $t('pages.chat.pin')"
        data-testid="chat-message-pin"
        @click="togglePin"
      >
        <VIcon :icon="isPinned ? mdiPinOff : mdiPin" />
      </VBtn>
      <VBtn
        v-if="canBlock && !isOwn"
        size="x-small"
        variant="text"
        icon
        :aria-label="$t('pages.chat.blockAuthor', { name: authorName })"
        data-testid="chat-message-block"
        @click="emit('block', message.authorId)"
      >
        <VIcon :icon="mdiAccountCancel" />
      </VBtn>
    </div>
  </article>
</template>

<script lang="ts" setup>
import {
  mdiAccountCancel,
  mdiDelete,
  mdiEmoticonOutline,
  mdiPencil,
  mdiPin,
  mdiPinOff,
  mdiReply,
} from '@mdi/js'
import { differenceInMinutes } from 'date-fns'
import {
  CHAT_BODY_MAX_LENGTH,
  type ChatMessage as ChatMessageEntry,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatEmojiPicker from '~/components/pages/general/chat/ChatEmojiPicker.vue'
import ChatReactions from '~/components/pages/general/chat/ChatReactions.vue'
import markdownFactory from '~/utils/markdownFactory'

// A message of the same author within this many minutes shares the header of the one before
const GROUP_MINUTES = 5

interface Props {
  message: ChatMessageEntry
  previous?: ChatMessageEntry
  viewerId: number | null
  isBlocked: boolean
  canWrite: boolean
  canModerate: boolean
  canBlock: boolean
  // whether the viewer may pin and unpin in this conversation
  canPin?: boolean
  isPinned?: boolean
  // the message that a pin or a search hit jumped to
  isHighlighted?: boolean
  // moderators delete in chat rooms only, so the page says whether this conversation is one
  isRoom?: boolean
  // only moderators write into a read-only room, so a reply is theirs as well
  isReadOnly?: boolean
  nicknameOf: (userId: number) => string | undefined
}

const props = withDefaults(defineProps<Props>(), {
  previous: undefined,
  canPin: false,
  isPinned: false,
  isHighlighted: false,
  isRoom: true,
  isReadOnly: false,
})

interface Emits {
  react: [emoji: string]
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
const $config = useRuntimeConfig()

const isRevealed = ref(false)
const isEditing = ref(false)
const isPickerOpen = ref(false)
const draft = ref('')

// The users list follows a renamed attendee, while a loaded message keeps the name it was loaded with, so the list's
// name comes first.
const authorName = computed(
  () =>
    props.nicknameOf(props.message.authorId) ?? props.message.authorNickname,
)
const replyAuthorName = computed(() => {
  const { replyTo } = props.message
  return replyTo
    ? (props.nicknameOf(replyTo.authorId) ?? replyTo.authorNickname)
    : ''
})

const isOwn = computed(() => props.message.authorId === props.viewerId)
const isDeleted = computed(() => props.message.deletedAt !== null)
const isCollapsed = computed(() => props.isBlocked && !isRevealed.value)
const isMentioned = computed(
  () =>
    props.viewerId !== null &&
    !isDeleted.value &&
    props.message.mentionedUserIds.includes(props.viewerId),
)

const hasHeader = computed(() => {
  const { previous, message } = props
  if (previous === undefined || message.replyTo) {
    return true
  }
  return (
    previous.authorId !== message.authorId ||
    differenceInMinutes(
      new Date(message.createdAt),
      new Date(previous.createdAt),
    ) >= GROUP_MINUTES
  )
})

const canDelete = computed(
  () =>
    !isDeleted.value &&
    ((isOwn.value && props.canWrite) || (props.canModerate && props.isRoom)),
)

const hasActions = computed(
  () => !isDeleted.value && !isCollapsed.value && props.viewerId !== null,
)

const render = computed(() =>
  markdownFactory($config.public.apiUrl, {
    chat: {
      nicknameOf: props.nicknameOf,
      viewerId: props.viewerId,
      unknownName: $i18n.t('pages.chat.unknownUser'),
    },
  }),
)
const html = computed(() => render.value(props.message.body))

const togglePin = () => {
  if (props.isPinned) {
    emit('unpin', props.message.id)
  } else {
    emit('pin', props.message.id)
  }
}

const pickEmoji = (emoji: string) => {
  isPickerOpen.value = false
  emit('react', emoji)
}

const startEdit = () => {
  draft.value = props.message.body
  isEditing.value = true
}

const saveEdit = () => {
  const body = draft.value.trim()
  if (!body) {
    return
  }
  isEditing.value = false
  if (body !== props.message.body) {
    emit('edit', props.message.id, body)
  }
}
</script>

<style scoped>
.chat-message {
  position: relative;
  padding: 2px 16px;
}

/* a new author starts a block of its own, its follow-ups stay tight under it */
.chat-message--first {
  margin-top: 12px;
  padding-top: 6px;
}

.chat-message:hover,
.chat-message:focus-within {
  background: rgb(var(--v-theme-surface-bright));
}

.chat-message--mentioned,
.chat-message--mentioned:hover,
.chat-message--mentioned:focus-within {
  background: rgba(var(--v-theme-warning), 0.1);
}

.chat-message--highlighted,
.chat-message--highlighted:hover,
.chat-message--highlighted:focus-within {
  background: rgba(var(--v-theme-primary), 0.18);
}

.chat-message-header {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.chat-message-header strong {
  font-weight: 600;
}

.chat-message-header time {
  color: rgb(var(--v-theme-dim));
}

/* a native button with its face removed, so the link sits in the line of text */
.chat-message-reveal {
  padding: 0;
  margin-left: 4px;
  border: 0;
  background: none;
  color: rgb(var(--v-theme-primary));
  font: inherit;
  cursor: pointer;
}

.chat-message-reveal:hover,
.chat-message-reveal:focus-visible {
  text-decoration: underline;
}

.chat-message-quote {
  display: flex;
  gap: 8px;
  max-width: 100%;
  margin-block: 4px 2px;
  padding: 2px 8px;
  border: var(--arena-seam);
  border-radius: 2px;
  background: rgba(var(--v-theme-on-surface), 0.03);
  font-size: 0.8125rem;
  text-align: left;
}

.chat-message-quote:hover {
  border-color: rgb(var(--v-theme-dim));
}

.chat-message-quote span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-message-body {
  overflow-wrap: anywhere;
}

.chat-message-body :deep(p) {
  margin: 0;
}

.chat-message-body :deep(.chat-mention) {
  padding: 0 2px;
  border-radius: 2px;
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
}

.chat-message-body :deep(.chat-mention--self) {
  background: rgba(var(--v-theme-warning), 0.3);
  color: inherit;
}

.chat-message-edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}

/* the toolbar sits at the corner of the hovered or focused message, and stays visible on a touch screen */
.chat-message-actions {
  position: absolute;
  top: -14px;
  right: 12px;
  display: none;
  border: var(--arena-seam);
  border-radius: var(--arena-radius);
  background: rgb(var(--v-theme-surface-bright));
}

.chat-message:hover .chat-message-actions,
.chat-message:focus-within .chat-message-actions {
  display: flex;
}

@media (hover: none) {
  .chat-message-actions {
    display: flex;
    position: static;
    justify-content: flex-end;
    border: none;
    background: transparent;
  }
}
</style>
