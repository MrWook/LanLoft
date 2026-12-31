<template>
  <section
    v-if="announcement.takeoverUntil"
    class="screen-takeover"
    data-testid="screen-takeover"
  >
    <h2 class="screen-takeover__label">
      {{ $t('pages.screen.announcement') }}
    </h2>
    <p class="screen-takeover__message" data-testid="screen-takeover-message">
      {{ announcement.message }}
    </p>
    <!-- shrinks to the end of the takeover, the width is the share of the time that is left -->
    <div class="screen-takeover__bar" aria-hidden="true">
      <div
        class="screen-takeover__remaining"
        :style="{ width: `${share * 100}%` }"
        data-testid="screen-takeover-remaining"
      />
    </div>
  </section>
</template>

<script lang="ts" setup>
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'

interface Props {
  announcement: AnnouncementEntry
  now: Date
  // server time minus the clock of the screen, as the takeover's times are the server's
  clockOffset: number
}

const props = defineProps<Props>()

const share = computed(() => {
  if (!props.announcement.takeoverUntil) {
    return 0
  }
  const until = Date.parse(props.announcement.takeoverUntil)
  const total = until - Date.parse(props.announcement.createdAt)
  const remaining = until - (props.now.getTime() + props.clockOffset)
  if (total <= 0) {
    return 0
  }
  return Math.min(1, Math.max(0, remaining / total))
})
</script>

<style lang="scss" scoped>
// above the whole screen, the corner clock included
.screen-takeover {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: 4vh;
  padding: 6vh 6vw 10vh;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}

.screen-takeover__label {
  margin: 0;
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.85;
}

.screen-takeover__message {
  margin: 0;
  font-size: clamp(3rem, 8vw, 8rem);
  font-weight: 800;
  line-height: 1.1;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.screen-takeover__bar {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 1.2vh;
  background: rgb(var(--v-theme-on-primary) / 0.25);
}

.screen-takeover__remaining {
  height: 100%;
  background: rgb(var(--v-theme-on-primary));
  // the clock ticks every few seconds, this makes the bar run smoothly in between
  transition: width 5s linear;
}
</style>
