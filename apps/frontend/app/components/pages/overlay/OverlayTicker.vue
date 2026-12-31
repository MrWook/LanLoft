<template>
  <div
    v-if="shown.length > 0"
    class="overlay-ticker"
    data-testid="overlay-ticker"
  >
    <ul
      class="overlay-ticker__track"
      :style="{ '--ticker-seconds': `${seconds}s` }"
    >
      <!-- the list twice, so the track wraps around without a gap -->
      <li
        v-for="(announcement, index) in [...shown, ...shown]"
        :key="`${index}-${announcement.id}`"
        class="overlay-ticker__item"
        :aria-hidden="index >= shown.length ? 'true' : undefined"
        data-testid="overlay-ticker-item"
      >
        {{ announcement.message }}
      </li>
    </ul>
  </div>
</template>

<script lang="ts" setup>
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'

interface Props {
  announcements: readonly AnnouncementEntry[]
  now: Date
}

const props = defineProps<Props>()

const maxAge = 6 * 60 * 60_000
const secondsPerCharacter = 0.18

// A targeted announcement is not meant for the viewers of a stream, whatever the list holds. An old one leaves the
// ticker, so the stream does not read yesterday's news all night.
const shown = computed(() =>
  props.announcements
    .filter(
      (announcement) =>
        !announcement.personal &&
        props.now.getTime() - new Date(announcement.createdAt).getTime() <=
          maxAge,
    )
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
)

// the speed stays the same however much text there is
const seconds = computed(() =>
  Math.max(
    20,
    Math.round(
      shown.value.reduce(
        (sum, { message }) => sum + message.length * secondsPerCharacter,
        0,
      ),
    ),
  ),
)
</script>

<style lang="scss" scoped>
// along the bottom of the scene, whatever the size of the page
.overlay-ticker {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  overflow: hidden;
  background: rgb(var(--v-theme-surface));
  border-top: 3px solid rgb(var(--v-theme-primary));
}

.overlay-ticker__track {
  display: flex;
  width: max-content;
  margin: 0;
  padding: 0;
  list-style: none;
  animation: overlay-ticker var(--ticker-seconds, 30s) linear infinite;
}

.overlay-ticker__item {
  flex: none;
  padding: 12px 64px;
  font-size: 1.75rem;
  font-weight: 600;
  white-space: nowrap;
}

@keyframes overlay-ticker {
  to {
    transform: translateX(-50%);
  }
}
</style>
