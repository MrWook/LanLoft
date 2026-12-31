<template>
  <span
    class="chat-online-dot"
    role="img"
    :aria-label="$t('pages.chat.online')"
    data-testid="chat-online-dot"
  />
</template>

<style scoped>
.chat-online-dot {
  display: inline-block;
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: rgb(var(--v-theme-success));
}
</style>
