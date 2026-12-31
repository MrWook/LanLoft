<template>
  <div class="screen-livestream" data-testid="screen-livestream">
    <!-- browsers only start a video on their own while it is muted -->
    <LivestreamPlayer :url="url" autoplay :max-width="maxWidth" />
  </div>
</template>

<script lang="ts" setup>
import LivestreamPlayer from '~/components/pages/gaming/livestream/LivestreamPlayer.vue'

interface Props {
  url: string
}

defineProps<Props>()

// as wide as the screen, but never higher than it
const maxWidth = 'calc(100dvh * 16 / 9)'
</script>

<style lang="scss" scoped>
.screen-livestream {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}
</style>
