<template>
  <div v-if="pins.length > 0" class="chat-pin-bar" data-testid="chat-pin-bar">
    <ul class="chat-pin-list">
      <li
        v-for="pin in shownPins"
        :key="pin.messageId"
        class="chat-pin-row"
        data-testid="chat-pin"
      >
        <VIcon :icon="mdiPin" size="small" class="chat-pin-icon" />
        <span
          v-if="isCollapsed(pin)"
          class="chat-pin-jump text-medium-emphasis"
          data-testid="chat-pin-blocked"
        >
          {{ $t('pages.chat.blockedMessage') }}
          <button
            type="button"
            class="chat-pin-reveal"
            data-testid="chat-pin-reveal"
            @click="revealedIds.add(pin.messageId)"
          >
            {{ $t('pages.chat.show') }}
          </button>
        </span>
        <button
          v-else
          type="button"
          class="chat-pin-jump"
          :title="$t('pages.chat.jumpToPin')"
          data-testid="chat-pin-jump"
          @click="emit('jump', pin.messageId)"
        >
          <strong>{{ authorNameOf(pin) }}</strong>
          <span class="chat-pin-text">{{ textOf(pin) }}</span>
        </button>
        <VBtn
          v-if="canPin"
          icon
          size="x-small"
          variant="text"
          :aria-label="$t('pages.chat.unpin')"
          data-testid="chat-pin-unpin"
          @click="emit('unpin', pin.messageId)"
        >
          <VIcon :icon="mdiPinOff" />
        </VBtn>
      </li>
    </ul>
    <VBtn
      v-if="pins.length > 1"
      size="x-small"
      variant="text"
      :aria-expanded="isExpanded"
      data-testid="chat-pin-toggle"
      @click="isExpanded = !isExpanded"
    >
      {{
        isExpanded
          ? $t('pages.chat.showFewerPins')
          : $t('pages.chat.showAllPins', { count: pins.length })
      }}
    </VBtn>
  </div>
</template>

<script lang="ts" setup>
import { mdiPin, mdiPinOff } from '@mdi/js'
import type { ChatPin } from '@repo/shared/src/api/general/chat/chat.schema'
import { plainChatText } from '~/utils/chatPlainText'

interface Props {
  // newest first
  pins: readonly ChatPin[]
  canPin: boolean
  blockedIds: ReadonlySet<number>
  nicknameOf: (userId: number) => string | undefined
}

const props = defineProps<Props>()

interface Emits {
  jump: [messageId: number]
  unpin: [messageId: number]
}

const emit = defineEmits<Emits>()
const $i18n = useI18n()

const isExpanded = ref(false)
// the pins of a blocked author that the viewer chose to show, like a message in the list
const revealedIds = reactive(new Set<number>())

const isCollapsed = (pin: ChatPin) =>
  props.blockedIds.has(pin.authorId) && !revealedIds.has(pin.messageId)

// The bar shows the newest pin, and all of them once expanded
const shownPins = computed(() =>
  isExpanded.value ? props.pins : props.pins.slice(0, 1),
)

// like a message, the users list's name comes first, so a rename shows without loading the pins again
const authorNameOf = (pin: ChatPin) =>
  props.nicknameOf(pin.authorId) ?? pin.authorName

const textOf = (pin: ChatPin) =>
  plainChatText(pin.body, props.nicknameOf, $i18n.t('pages.chat.unknownUser'))
</script>

<style scoped>
.chat-pin-bar {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px 4px 16px;
  border-bottom: var(--arena-seam);
  background: rgb(var(--v-theme-surface-bright));
}

.chat-pin-list {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.chat-pin-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}

.chat-pin-icon {
  flex: none;
  color: rgb(var(--v-theme-primary));
}

/* a plain button, so the browser's button face and border have to go */
.chat-pin-jump {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  padding: 4px 0;
  border: 0;
  background: none;
  text-align: left;
}

.chat-pin-reveal {
  color: rgb(var(--v-theme-primary));
  text-decoration: underline;
}

.chat-pin-text {
  overflow: hidden;
  color: rgb(var(--v-theme-dim));
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
