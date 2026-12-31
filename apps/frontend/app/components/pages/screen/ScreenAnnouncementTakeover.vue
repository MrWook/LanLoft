<template>
  <section
    v-if="announcement.takeoverUntil"
    class="screen-takeover"
    data-testid="screen-takeover"
  >
    <h2 class="screen-takeover__label">
      {{ $t('pages.screen.announcement') }}
    </h2>
    <p
      class="screen-takeover__message"
      :class="{
        'screen-takeover__message--long': length > LONG_MESSAGE,
        'screen-takeover__message--very-long': length > VERY_LONG_MESSAGE,
      }"
      data-testid="screen-takeover-message"
    >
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
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'

interface Props {
  announcement: AnnouncementEntry
  now: Date
  // server time minus the clock of the screen, as the takeover's times are the server's
  clockOffset: number
}

const props = defineProps<Props>()

// The font shrinks with the length like the one of the regular panel, so a long message fits the screen instead of
// running off it.
const LONG_MESSAGE = Math.round(ANNOUNCEMENT_MAX_LENGTH * 0.3)
const VERY_LONG_MESSAGE = Math.round(ANNOUNCEMENT_MAX_LENGTH * 0.65)
const length = computed(() => props.announcement.message.length)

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
  font-size: max(3rem, min(6.5vw, 11.6vh));
  font-weight: 800;
  line-height: 1.1;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.screen-takeover__message--long {
  font-size: max(2rem, min(4.2vw, 7.5vh));
}

.screen-takeover__message--very-long {
  font-size: max(1.5rem, min(2.8vw, 5vh));
  font-weight: 700;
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
