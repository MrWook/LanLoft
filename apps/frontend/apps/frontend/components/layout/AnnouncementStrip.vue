<template>
  <!-- always rendered, since a live region is only announced reliably when its content changes -->
  <div aria-live="assertive" aria-atomic="true">
    <div
      v-if="current"
      class="announcement-strip bg-announcement"
      data-testid="announcement-strip"
      @mouseenter="isHovered = true"
      @mouseleave="isHovered = false"
      @focusin="isFocused = true"
      @focusout="isFocused = false"
    >
      <VIcon
        :icon="mdiBullhorn"
        size="large"
        class="announcement-strip__icon"
      />
      <div class="announcement-strip__text">
        <div class="announcement-strip__label text-caption">
          {{ $t('pages.announcements.strip.label') }} ·
          {{ format(new Date(current.createdAt), 'HH:mm', { in: inTimeZone }) }}
        </div>
        <div class="announcement-strip__message">{{ current.message }}</div>
      </div>
      <span
        v-if="waitingCount > 0"
        class="announcement-strip__waiting text-caption"
      >
        <!-- the number alone is no sentence, so screen readers get the text instead -->
        <span aria-hidden="true">+{{ waitingCount }}</span>
        <span class="d-sr-only">
          {{
            $t(
              'pages.announcements.strip.waiting',
              { count: waitingCount },
              waitingCount,
            )
          }}
        </span>
      </span>
      <VBtn
        :icon="mdiClose"
        :aria-label="$t('pages.announcements.strip.close')"
        variant="text"
        class="announcement-strip__close"
        data-testid="announcement-strip-close"
        @click="dismiss"
      />
      <div
        :style="{
          transform: `scaleX(${remaining / ANNOUNCEMENT_DISPLAY_MS})`,
        }"
        class="announcement-strip__progress"
        data-testid="announcement-strip-progress"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { mdiBullhorn, mdiClose } from '@mdi/js'
import { format } from 'date-fns'
import useAnnouncementStrip, {
  ANNOUNCEMENT_DISPLAY_MS,
} from '~/composables/useAnnouncementStrip'
import useTimeZone from '~/composables/useTimeZone'

// The layout mounts this once at a time. The state of the strip lives in useState, since entering or leaving the
// error page mounts the layout anew: the new strip goes on where the last one left off instead of showing the
// announcements of the last 10 minutes again.
const { current, waitingCount, remaining, isHovered, isFocused, dismiss } =
  useAnnouncementStrip()
const { inTimeZone } = useTimeZone()
</script>

<style lang="scss" scoped>
.announcement-strip {
  // Vuetify sets the layout variables on VMain: under the app bar, next to the sidebar. It overlays
  // the page instead of pushing it down, so the strip appearing does not make the content jump.
  position: fixed;
  top: var(--v-layout-top);
  left: var(--v-layout-left);
  right: var(--v-layout-right);
  // Vuetify's layout z-indexes depend on the number of layout items (the app bar is about 1006, the
  // sidebar about 1008 here): above the page content, below the app bar, the drawers and the overlays
  z-index: 1005;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 8px 8px 16px;
}

.announcement-strip__icon,
.announcement-strip__close {
  flex: 0 0 auto;
}

.announcement-strip__text {
  flex: 1 1 auto;
  min-width: 0;
}

.announcement-strip__label {
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 600;
  opacity: 0.8;
}

.announcement-strip__message {
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.4;
  // a long word does not widen the strip, a line break of the author stays
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.announcement-strip__waiting {
  flex: 0 0 auto;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.18);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.announcement-strip__progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(0, 0, 0, 0.4);
  // scaled instead of resized, so that the 100ms ticks do not lay out the page again
  transform-origin: left;
  transition: transform 100ms linear;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
