<template>
  <div class="chat-page">
    <LayoutWidgetPageHeader name="chat" :title="$t('menu.party.chat')">
      <template v-if="isPhone && selectedId !== null" #prepend>
        <VBtn
          icon
          :aria-label="$t('pages.chat.back')"
          data-testid="chat-back"
          @click="closeConversation"
        >
          <VIcon :icon="mdiArrowLeft" />
        </VBtn>
      </template>
    </LayoutWidgetPageHeader>

    <div class="chat-layout">
      <aside v-if="!isPhone || selectedId === null" class="chat-aside">
        <ChatSidebar
          :conversations="conversations"
          :open-id="openId"
          :nickname-of="nicknameOf"
          :can-write="canWrite"
          @select="selectConversation"
          @new-direct="isDirectDialogOpen = true"
          @new-group="openGroupDialog(null)"
          @pick-user="openDirectAndSelect"
          @pick-message="openSearchHit"
        />
      </aside>

      <section
        v-if="!isPhone || selectedId !== null"
        class="chat-conversation"
        data-testid="chat-conversation"
      >
        <template v-if="openConversation">
          <header class="chat-conversation-header">
            <VIcon
              v-if="isRoom"
              :icon="mdiPound"
              size="small"
              class="chat-conversation-icon"
            />
            <PresenceDot
              v-else-if="openPartnerId !== null"
              :user-id="openPartnerId"
            />
            <div class="chat-conversation-heading">
              <h2 class="chat-conversation-title">{{ openName }}</h2>
              <p
                v-if="openSubtitle"
                class="chat-conversation-subtitle text-caption"
                data-testid="chat-conversation-subtitle"
              >
                {{ openSubtitle }}
              </p>
            </div>
            <template v-if="isLeavableGroup">
              <VBtn
                v-if="isEditableByViewer"
                icon
                size="small"
                variant="text"
                :aria-label="$t('pages.chat.editGroup')"
                data-testid="chat-edit-group"
                @click="openGroupDialog(openConversation)"
              >
                <VIcon :icon="mdiPencil" />
              </VBtn>
              <VBtn
                icon
                size="small"
                variant="text"
                :aria-label="$t('pages.chat.leaveGroup')"
                data-testid="chat-leave-group"
                @click="onLeave(openConversation)"
              >
                <VIcon :icon="mdiExitToApp" />
              </VBtn>
            </template>
          </header>

          <ChatPinBar
            :pins="pins"
            :can-pin="canPinHere"
            :blocked-ids="blockedIds"
            :nickname-of="nicknameOf"
            @jump="showPinned"
            @unpin="unpin"
          />

          <ChatMessageList
            ref="list"
            :conversation-id="openConversation.id"
            :messages="messages"
            :has-older="hasOlder"
            :load-older="loadOlder"
            :has-newer="hasNewer"
            :load-newer="loadNewer"
            :viewer-id="viewerId"
            :blocked-ids="blockedIds"
            :can-write="canWrite"
            :can-moderate="canModerate"
            :can-block="canBlock"
            :can-pin="canPinHere"
            :pinned-ids="pinnedIds"
            :focus-id="focusId"
            :is-room="isRoom"
            :is-read-only="isReadOnlyHere"
            :nickname-of="nicknameOf"
            @at-bottom="setAtBottom"
            @react="toggleReaction"
            @reply="replyTo = $event"
            @edit="edit"
            @remove="onDelete"
            @block="onBlock"
            @jump="onJump"
            @pin="pin"
            @unpin="unpin"
          />

          <ChatComposer
            v-if="canSendHere"
            :candidates="mentionCandidates"
            :reply-to="replyTo"
            :conversation-id="openConversation.id"
            :on-send="onSend"
            @cancel-reply="replyTo = null"
          />
          <p v-else class="chat-conversation-note" data-testid="chat-read-only">
            {{
              canWrite
                ? $t('pages.chat.roomReadOnly')
                : $t('pages.chat.readOnly')
            }}
          </p>
        </template>
        <p v-else class="chat-conversation-empty">
          {{ $t('pages.chat.pickConversation') }}
        </p>
      </section>
    </div>

    <ChatNewConversationDialog
      v-model="isDirectDialogOpen"
      :users="users"
      @pick="openDirectAndSelect"
    />
    <ChatGroupDialog
      v-model="isGroupDialogOpen"
      :users="users"
      :conversation="editedGroup"
      :submit="submitGroup"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="$t('pages.chat.delete')"
      :text="$t('pages.chat.deleteConfirm')"
      @confirm="onConfirmDelete"
    />
    <DialogConfirm
      v-model="isBlockDialogOpen"
      :data="blockDialogData"
      :title="$t('pages.chat.blockAuthor', { name: blockedName })"
      :text="$t('pages.chat.blockConfirm', { name: blockedName })"
      :confirm-text="$t('pages.chat.blockAuthor', { name: blockedName })"
      @confirm="block"
    />
    <DialogConfirm
      v-model="isLeaveDialogOpen"
      :data="leaveDialogData"
      :title="$t('pages.chat.leaveGroup')"
      :text="$t('pages.chat.leaveConfirm', { name: leaveName })"
      :confirm-text="$t('pages.chat.leaveGroup')"
      @confirm="onConfirmLeave"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiArrowLeft, mdiExitToApp, mdiPencil, mdiPound } from '@mdi/js'
import { useTimeoutFn } from '@vueuse/core'
import { useDisplay } from 'vuetify'
import {
  ChatConversationKind,
  type ChatConversation,
  type ChatMessage,
} from '@repo/shared/src/api/general/chat/chat.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import ChatComposer from '~/components/pages/general/chat/ChatComposer.vue'
import ChatGroupDialog from '~/components/pages/general/chat/ChatGroupDialog.vue'
import ChatMessageList from '~/components/pages/general/chat/ChatMessageList.vue'
import ChatNewConversationDialog from '~/components/pages/general/chat/ChatNewConversationDialog.vue'
import ChatPinBar from '~/components/pages/general/chat/ChatPinBar.vue'
import PresenceDot from '~/components/PresenceDot.vue'
import ChatSidebar from '~/components/pages/general/chat/ChatSidebar.vue'
import useChat from '~/composables/pages/general/useChat'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'

const $i18n = useI18n()
useHead({ title: computed(() => $i18n.t('menu.party.chat')) })

const {
  conversations,
  openId,
  messages,
  pins,
  hasOlder,
  hasNewer,
  onlineIds,
  users,
  viewer,
  blockedIds,
  ready,
  open,
  openAt,
  loadOlder,
  loadNewer,
  jumpTo,
  setAtBottom,
  send,
  edit,
  remove,
  toggleReaction,
  pin,
  unpin,
  canPin,
  openDirect,
  createGroup,
  editGroup,
  leave,
  block,
} = useChat()
const { user } = useUser()
const { checkPermissionByRouteName } = usePermissions()
const { xs: isPhone } = useDisplay()
const route = useRoute()

const viewerId = computed(() => user.value.userId)
const canWrite = computed(() => checkPermissionByRouteName('chatWrite'))
const canModerate = computed(() => checkPermissionByRouteName('chatModerate'))
const canBlock = computed(() => checkPermissionByRouteName('chatBlocks'))

const replyTo = ref<ChatMessage | null>(null)

// ?c names the open conversation, so a reload and a link keep it
const selectedId = computed(() => {
  const { c } = route.query
  const raw = Array.isArray(c) ? c.at(0) : c
  const value = raw ? Number(raw) : Number.NaN
  return Number.isInteger(value) ? value : null
})

// A conversation of the link that the viewer can't read (or doesn't have any more) leaves the address clean.
void ready.then(async () => {
  const id = selectedId.value
  if (id !== null && !conversations.value.some((entry) => entry.id === id)) {
    await navigateTo({ query: {} })
  }
})

const selectConversation = async (id: number) => {
  await navigateTo({ query: { c: String(id) } })
}

const closeConversation = async () => {
  await navigateTo({ query: {} })
}

const openConversation = computed(
  () => conversations.value.find(({ id }) => id === openId.value) ?? null,
)

// Like the composer, pinning needs chatWrite, and the server refuses a direct message with a block, so the toggle stays
// away from both.
const canPinHere = computed(() => {
  const conversation = openConversation.value
  if (conversation === null || !canWrite.value) {
    return false
  }
  const isBlockedDirect =
    conversation.kind === ChatConversationKind.DIRECT &&
    conversation.partnerId !== null &&
    blockedIds.value.has(conversation.partnerId)
  return !isBlockedDirect && canPin(conversation)
})
const pinnedIds = computed(
  () => new Set(pins.value.map((pinned) => pinned.messageId)),
)

const isRoom = computed(
  () => openConversation.value?.kind === ChatConversationKind.ROOM,
)

// Only moderators write into a read-only room, like the send route checks it.
const isReadOnlyHere = computed(
  () => openConversation.value?.isReadOnly === true,
)
const canSendHere = computed(
  () => canWrite.value && (!isReadOnlyHere.value || canModerate.value),
)

// a mention names someone who gets the message, so the people of the conversation: everyone for a chat room
const mentionCandidates = computed(() => {
  const conversation = openConversation.value
  if (!conversation || conversation.kind === ChatConversationKind.ROOM) {
    return users.value
  }
  return users.value.filter(({ id }) => conversation.memberIds.includes(id))
})

// Nicknames of the users list, the viewer and everyone who wrote in the open conversation
const nicknames = computed(() => {
  const known = new Map<number, string>()
  messages.value.forEach(({ authorId, authorNickname }) => {
    known.set(authorId, authorNickname)
  })
  users.value.forEach(({ id, nickname }) => {
    known.set(id, nickname)
  })
  if (viewer.value) {
    known.set(viewer.value.id, viewer.value.nickname)
  }
  return known
})
const nicknameOf = (userId: number) => nicknames.value.get(userId)

const openName = computed(() => {
  const conversation = openConversation.value
  if (!conversation) {
    return ''
  }
  if (conversation.kind === ChatConversationKind.DIRECT) {
    const partner =
      conversation.partnerId === null
        ? undefined
        : nicknameOf(conversation.partnerId)
    return partner ?? $i18n.t('pages.chat.unknownUser')
  }
  return conversation.name ?? ''
})

const openPartnerId = computed(() => {
  const conversation = openConversation.value
  return conversation?.kind === ChatConversationKind.DIRECT
    ? conversation.partnerId
    : null
})

const isPartnerOnline = computed(() => {
  const conversation = openConversation.value
  return (
    conversation?.kind === ChatConversationKind.DIRECT &&
    conversation.partnerId !== null &&
    onlineIds.value.has(conversation.partnerId)
  )
})

// A chat group names how many are in it, a direct message whether the partner is there; a chat room is everyone's
const openSubtitle = computed(() => {
  const conversation = openConversation.value
  if (conversation?.kind === ChatConversationKind.GROUP) {
    return $i18n.t('pages.chat.memberCount', conversation.memberIds.length)
  }
  return isPartnerOnline.value ? $i18n.t('pages.chat.online') : ''
})

// Every member leaves a chat group, a feature's one included; a chat room belongs to the admin
const isLeavableGroup = computed(
  () =>
    canWrite.value &&
    openConversation.value?.kind === ChatConversationKind.GROUP,
)
// Only the owner changes the name and the members, and a feature's group has no owner but its team or search
const isEditableByViewer = computed(
  () =>
    isLeavableGroup.value &&
    !openConversation.value?.isFeatureOwned &&
    openConversation.value?.ownerId === viewerId.value,
)

const openDirectAndSelect = async (userId: number) => {
  await openDirect(userId)
  // the new direct message is open, so the address follows
  if (openId.value !== null) {
    await selectConversation(openId.value)
  }
}

// The reply stays set until the server took the message, like the text of the composer.
const onSend = async (payload: {
  body: string
  reply: { messageId: number; ping: boolean } | undefined
}) => {
  const isSent = await send(payload.body, payload.reply)
  if (isSent && replyTo.value?.id === payload.reply?.messageId) {
    replyTo.value = null
  }
  return isSent
}

const HIGHLIGHT_MS = 3000

// The message that a pin or a search hit jumped to, marked for a moment
const focusId = ref<number | null>(null)
const { start: startHighlightTimer } = useTimeoutFn(
  () => {
    focusId.value = null
  },
  HIGHLIGHT_MS,
  { immediate: false },
)

// Opens the conversation at the message when it isn't loaded, and scrolls to it. The null in between lets the same
// message be jumped to twice.
const showMessage = async (conversationId: number, messageId: number) => {
  focusId.value = null
  await nextTick()
  focusId.value = messageId
  await openAt(conversationId, messageId)
  startHighlightTimer()
}

const showPinned = async (messageId: number) => {
  const id = openId.value
  if (id !== null) {
    await showMessage(id, messageId)
  }
}

// A search hit in another conversation than the open one: the address changes first, and the watcher below opens the
// conversation at the message instead of at its end.
const searchHit: {
  value: { conversationId: number; messageId: number } | null
} = { value: null }

watch(
  selectedId,
  async (id) => {
    replyTo.value = null
    // any change of the selection uses up the hit, so one whose navigation never happened can't fire later
    const hit = searchHit.value
    searchHit.value = null
    if (id === null) {
      return
    }
    if (hit !== null && hit.conversationId === id) {
      await showMessage(id, hit.messageId)
    } else {
      await open(id)
    }
  },
  { immediate: true },
)

const openSearchHit = async (conversationId: number, messageId: number) => {
  if (openId.value === conversationId) {
    await showMessage(conversationId, messageId)
    return
  }
  searchHit.value = { conversationId, messageId }
  await selectConversation(conversationId)
}

const list = ref<InstanceType<typeof ChatMessageList> | null>(null)
const onJump = async (messageId: number) => {
  await jumpTo(messageId)
  await list.value?.scrollToMessage(messageId)
}

const isDirectDialogOpen = ref(false)
const isGroupDialogOpen = ref(false)
const editedGroup = ref<ChatConversation | null>(null)
const openGroupDialog = (conversation: ChatConversation | null) => {
  editedGroup.value = conversation
  isGroupDialogOpen.value = true
}

const submitGroup = async (name: string, memberIds: readonly number[]) => {
  const group = editedGroup.value
  if (group) {
    await editGroup(group.id, { name, memberIds })
  } else {
    await createGroup(name, memberIds)
    // the new group is open, so the address follows
    if (openId.value !== null) {
      await selectConversation(openId.value)
    }
  }
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ChatMessage>()
const onConfirmDelete = async (message: ChatMessage) => {
  await remove(message.id)
}

const {
  isConfirmDialogOpen: isBlockDialogOpen,
  confirmDialogData: blockDialogData,
  onDelete: onBlock,
} = useConfirmationDialog<number>()
const blockedName = computed(() =>
  blockDialogData.value === undefined
    ? ''
    : (nicknameOf(blockDialogData.value) ?? $i18n.t('pages.chat.unknownUser')),
)

const {
  isConfirmDialogOpen: isLeaveDialogOpen,
  confirmDialogData: leaveDialogData,
  onDelete: onLeave,
} = useConfirmationDialog<ChatConversation>()
const leaveName = computed(() => leaveDialogData.value?.name ?? '')
const onConfirmLeave = async (group: ChatConversation) => {
  await leave(group.id)
  if (selectedId.value === group.id) {
    await closeConversation()
  }
}
</script>

<style scoped>
.chat-page {
  display: flex;
  flex-direction: column;
  /* the conversation fills the screen below the app bar, and its list scrolls inside */
  height: calc(100dvh - var(--v-layout-top, 64px) - 32px);
  min-height: 360px;
}

.chat-layout {
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 12px;
}

.chat-aside,
.chat-conversation {
  border: var(--arena-seam);
  border-radius: var(--arena-radius);
  background: rgb(var(--v-theme-surface));
}

.chat-aside {
  flex: none;
  width: 280px;
  overflow-y: auto;
  padding-bottom: 8px;
}

.chat-conversation {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.chat-conversation-header {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 4px 8px 4px 16px;
  border-bottom: var(--arena-seam);
}

.chat-conversation-icon {
  color: rgb(var(--v-theme-dim));
}

.chat-conversation-heading {
  flex: 1;
  min-width: 0;
}

.chat-conversation-title {
  overflow: hidden;
  font-size: 1.0625rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-conversation-subtitle {
  color: rgb(var(--v-theme-dim));
  line-height: 1.2;
}

.chat-conversation-note {
  padding: 14px 16px;
  border-top: var(--arena-seam);
  color: rgb(var(--v-theme-dim));
}

.chat-conversation-empty {
  display: grid;
  flex: 1;
  place-items: center;
  padding: 24px;
  color: rgb(var(--v-theme-dim));
  text-align: center;
}

@media (max-width: 599px) {
  .chat-aside {
    width: 100%;
  }
}
</style>
