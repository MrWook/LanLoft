<template>
  <nav class="chat-sidebar" :aria-label="$t('pages.chat.conversations')">
    <ChatSearch
      v-model:is-searching="isSearching"
      :nickname-of="nicknameOf"
      @pick-user="(userId) => emit('pickUser', userId)"
      @pick-group="(id) => emit('select', id)"
      @pick-message="
        (conversationId, messageId) =>
          emit('pickMessage', conversationId, messageId)
      "
    />
    <section
      v-for="section in isSearching ? [] : sections"
      :key="section.kind"
      class="chat-sidebar-section"
    >
      <div class="chat-sidebar-heading">
        <h2 class="chat-sidebar-title">{{ $t(section.title) }}</h2>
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
            <VIcon
              v-else-if="featureIconOf(conversation)"
              :icon="featureIconOf(conversation)"
              size="small"
              class="chat-sidebar-feature-icon"
              data-testid="chat-feature-icon"
            />
            <VIcon
              v-if="conversation.isReadOnly"
              :icon="mdiBullhornOutline"
              size="small"
              class="chat-sidebar-feature-icon"
              data-testid="chat-read-only-icon"
            />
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
      <!-- with no conversation at all, the line below the sections says it once for all of them -->
      <p
        v-if="
          section.empty &&
          section.items.length === 0 &&
          conversations.length > 0
        "
        class="chat-sidebar-empty"
        :data-testid="`chat-empty-${section.kind}`"
      >
        {{ $t(section.empty) }}
      </p>
    </section>
    <p
      v-if="conversations.length === 0 && !isSearching"
      class="chat-sidebar-empty"
    >
      {{ $t('pages.chat.noConversations') }}
    </p>
  </nav>
</template>

<script lang="ts" setup>
import {
  mdiAccountSearch,
  mdiBullhornOutline,
  mdiPlus,
  mdiTournament,
} from '@mdi/js'
import {
  CHAT_UNREAD_CAP,
  ChatConversationKind,
  ChatOwnerFeature,
  type ChatConversation,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatSearch from '~/components/pages/general/chat/ChatSearch.vue'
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
  pickUser: [userId: number]
  pickMessage: [conversationId: number, messageId: number]
}

const emit = defineEmits<Emits>()
const isSearching = ref(false)
const $i18n = useI18n()

const sections = computed(() => [
  {
    kind: ChatConversationKind.ROOM,
    title: 'pages.chat.sectionRooms',
    addLabel: '',
    add: null,
    empty: null,
    items: props.conversations.filter(
      ({ kind }) => kind === ChatConversationKind.ROOM,
    ),
  },
  {
    kind: ChatConversationKind.GROUP,
    title: 'pages.chat.sectionGroups',
    addLabel: 'pages.chat.newGroup',
    add: 'group' as const,
    empty: 'pages.chat.noGroups',
    items: props.conversations.filter(
      ({ kind }) => kind === ChatConversationKind.GROUP,
    ),
  },
  {
    kind: ChatConversationKind.DIRECT,
    title: 'pages.chat.sectionDirect',
    addLabel: 'pages.chat.newDirect',
    add: 'direct' as const,
    empty: 'pages.chat.noDirect',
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

// A chat group of a team or a search shows the feature it belongs to
const featureIconOf = (conversation: ChatConversation) => {
  switch (conversation.ownerFeature) {
    case ChatOwnerFeature.TOURNAMENT_TEAM:
      return mdiTournament
    case ChatOwnerFeature.GAME_SEARCH:
      return mdiAccountSearch
    default:
      return undefined
  }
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
  gap: 8px;
  padding: 16px 8px 4px 16px;
}

/* the same quiet label as the group headings of the app's menu */
.chat-sidebar-title {
  font-family: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  line-height: 1.5;
  text-transform: uppercase;
  color: rgb(var(--v-theme-dim));
}

.chat-sidebar-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* a plain button, so the browser's grey button face and border have to go */
.chat-sidebar-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 40px;
  padding: 8px 16px;
  border: 0;
  background: none;
  text-align: left;
}

.chat-sidebar-row:hover {
  background: rgb(var(--v-theme-surface-bright));
}

/* the open conversation is lit by its amber text and a faint tint, the badges keep the right edge */
.chat-sidebar-row--open,
.chat-sidebar-row--open:hover {
  background: rgba(var(--v-theme-primary), 0.08);
  color: rgb(var(--v-theme-primary));
}

.chat-sidebar-feature-icon {
  flex: none;
  color: rgb(var(--v-theme-dim));
}

.chat-sidebar-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-sidebar-badge {
  min-width: 22px;
  padding: 1px 6px;
  border-radius: 2px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.4;
  text-align: center;
}

.chat-sidebar-badge--mention {
  border: 1px solid rgb(var(--v-theme-error));
  background: transparent;
  color: rgb(var(--v-theme-error));
}

.chat-sidebar-empty {
  padding: 8px 16px;
  color: rgb(var(--v-theme-dim));
}
</style>
