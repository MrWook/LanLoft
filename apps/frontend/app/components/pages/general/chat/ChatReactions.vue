<template>
  <div v-if="reactions.length" class="chat-reactions">
    <VChip
      v-for="reaction in reactions"
      :key="reaction.emoji"
      size="small"
      variant="outlined"
      :color="isReacted(reaction) ? 'primary' : undefined"
      :class="{ 'chat-reaction--reacted': isReacted(reaction) }"
      :disabled="!canWrite"
      :title="titleOf(reaction)"
      :aria-pressed="isReacted(reaction)"
      data-testid="chat-reaction"
      @click="emit('toggle', reaction.emoji)"
    >
      <!-- plain text, an emoji and a count -->
      {{ reaction.emoji }} {{ reaction.userIds.length }}
    </VChip>
  </div>
</template>

<script lang="ts" setup>
import type { ChatMessage } from '@repo/shared/src/api/general/chat/chat.schema'

type Reaction = ChatMessage['reactions'][number]

interface Props {
  reactions: readonly Reaction[]
  viewerId: number | null
  canWrite: boolean
  nicknameOf: (userId: number) => string | undefined
}

const props = defineProps<Props>()
const emit = defineEmits<{ toggle: [emoji: string] }>()
const $i18n = useI18n()

const isReacted = (reaction: Reaction) =>
  props.viewerId !== null && reaction.userIds.includes(props.viewerId)

const titleOf = (reaction: Reaction) =>
  $i18n.t('pages.chat.reactionTitle', {
    emoji: reaction.emoji,
    names: reaction.userIds
      .map((id) => props.nicknameOf(id) ?? $i18n.t('pages.chat.unknownUser'))
      .join(', '),
  })
</script>

<style scoped>
.chat-reactions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.chat-reactions .v-chip {
  border-color: rgb(var(--v-theme-seam));
  letter-spacing: 0;
}

.chat-reactions .chat-reaction--reacted {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.14);
}
</style>
