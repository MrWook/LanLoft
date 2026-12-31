<template>
  <span>
    <template v-for="(part, index) in parts" :key="index">
      <mark v-if="part.isMatch" class="chat-marked" data-testid="chat-mark">
        {{ part.text }}
      </mark>
      <template v-else>{{ part.text }}</template>
    </template>
  </span>
</template>

<script lang="ts" setup>
import type { TextPart } from '~/utils/chatPlainText'

// The pieces are text nodes, never html, so a message can't inject markup through the marked term
interface Props {
  parts: readonly TextPart[]
}

defineProps<Props>()
</script>

<style scoped>
.chat-marked {
  background: rgba(var(--v-theme-primary), 0.35);
  color: inherit;
}
</style>
