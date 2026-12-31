<template>
  <nav class="chat-sidebar" :aria-label="$t('pages.chat.conversations')">
    <section
      v-for="section in sections"
      :key="section.kind"
      class="chat-sidebar-section"
    >
      <div class="chat-sidebar-heading">
        <h2 class="text-subtitle-2">{{ $t(section.title) }}</h2>
        <VBtn
          v-if="canWrite && section.add"
          icon
          size="x-small"
          variant="text"
          :aria-label="$t(section.addLabel)"
          :data-testid="`chat-add-${section.add}`"
          @click="onAdd(section.add)"
        >
          <VIcon :icon="mdiPlus" />
        </VBtn>
      </div>
      <ul class="chat-sidebar-list">
        <li v-for="conversation in section.items" :key="conversation.id">
          <button
            type="button"
            class="chat-sidebar-row"
            :class="{ 'chat-sidebar-row--open': conversation.id === openId }"
            :aria-current="conversation.id === openId ? 'true' : undefined"
            :data-testid="`chat-conversation-${conversation.id}`"
            @click="emit('select', conversation.id)"
          >
            <ChatOnlineDot v-if="isPartnerOnline(conversation)" />
            <span class="chat-sidebar-name">{{ nameOf(conversation) }}</span>
            <span
              v-if="conversation.mentionCount > 0"
              class="chat-sidebar-badge chat-sidebar-badge--mention"
              data-testid="chat-mention-badge"
            >
              @{{ conversation.mentionCount }}
            </span>
            <span
              v-if="conversation.unreadCount > 0"
              class="chat-sidebar-badge"
              :aria-label="
                $t('pages.chat.unreadCount', {
                  count: conversation.unreadCount,
                })
              "
              data-testid="chat-unread-badge"
            >
              {{ unreadText(conversation.unreadCount) }}
            </span>
          </button>
        </li>
      </ul>
    </section>
    <p v-if="conversations.length === 0" class="text-medium-emphasis pa-2">
      {{ $t('pages.chat.noConversations') }}
    </p>
  </nav>
</template>

<script lang="ts" setup>
import { mdiPlus } from '@mdi/js'
import {
  CHAT_UNREAD_CAP,
  ChatConversationKind,
  type ChatConversation,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatOnlineDot from '~/components/pages/general/chat/ChatOnlineDot.vue'

interface Props {
  conversations: readonly ChatConversation[]
  openId: number | null
  onlineIds: ReadonlySet<number>
  nicknameOf: (userId: number) => string | undefined
  canWrite: boolean
}

const props = defineProps<Props>()

interface Emits {
  select: [id: number]
  newDirect: []
  newGroup: []
}

const emit = defineEmits<Emits>()
const $i18n = useI18n()

const sections = computed(() => [
  {
    kind: ChatConversationKind.ROOM,
    title: 'pages.chat.sectionRooms',
    addLabel: '',
    add: null,
    items: props.conversations.filter(
      ({ kind }) => kind === ChatConversationKind.ROOM,
    ),
  },
  {
    kind: ChatConversationKind.GROUP,
    title: 'pages.chat.sectionGroups',
    addLabel: 'pages.chat.newGroup',
    add: 'group' as const,
    items: props.conversations.filter(
      ({ kind }) => kind === ChatConversationKind.GROUP,
    ),
  },
  {
    kind: ChatConversationKind.DIRECT,
    title: 'pages.chat.sectionDirect',
    addLabel: 'pages.chat.newDirect',
    add: 'direct' as const,
    items: props.conversations.filter(
      ({ kind }) => kind === ChatConversationKind.DIRECT,
    ),
  },
])

const onAdd = (add: 'group' | 'direct') => {
  if (add === 'group') {
    emit('newGroup')
  } else {
    emit('newDirect')
  }
}

const nameOf = (conversation: ChatConversation) => {
  if (conversation.kind === ChatConversationKind.DIRECT) {
    const partner =
      conversation.partnerId === null
        ? undefined
        : props.nicknameOf(conversation.partnerId)
    return partner ?? $i18n.t('pages.chat.unknownUser')
  }
  return conversation.name ?? ''
}

const isPartnerOnline = (conversation: ChatConversation) =>
  conversation.kind === ChatConversationKind.DIRECT &&
  conversation.partnerId !== null &&
  props.onlineIds.has(conversation.partnerId)

// The backend counts one past the cap, so the cap and above reads as "more than 99"
const unreadText = (count: number) =>
  count > CHAT_UNREAD_CAP ? `${CHAT_UNREAD_CAP}+` : String(count)
</script>

<style scoped>
.chat-sidebar-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px 0;
}

.chat-sidebar-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.chat-sidebar-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  text-align: left;
}

.chat-sidebar-row:hover,
.chat-sidebar-row--open {
  background: rgba(var(--v-theme-primary), 0.12);
}

.chat-sidebar-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-sidebar-badge {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-size: 0.75rem;
  text-align: center;
}

.chat-sidebar-badge--mention {
  background: rgb(var(--v-theme-error));
  color: rgb(var(--v-theme-on-error));
}
</style>
