<template>
  <!-- An overlay is a browser source of the stream: no navigation, no background, the scene shows through -->
  <VApp
    :theme="theme"
    class="overlay-layout"
    :style="style"
    data-testid="overlay-layout"
  >
    <VMain class="overlay-layout__main">
      <div class="overlay-layout__scaled">
        <slot />
      </div>
    </VMain>
  </VApp>
</template>

<script lang="ts" setup>
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useOverlayOptions from '~/composables/useOverlayOptions'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'

const { scale, theme, accent } = useOverlayOptions()

// Vuetify's colors are the three channels of a color, e.g. 255,178,30, so an accent replaces the primary color of the
// theme for everything in the overlay
const accentChannels = computed(() => {
  const hex = accent.value
  if (hex === null) {
    return null
  }
  return [1, 3, 5]
    .map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
    .join(',')
})

const style = computed(() => ({
  '--overlay-scale': String(scale.value),
  ...(accentChannels.value === null
    ? {}
    : { '--v-theme-primary': accentChannels.value }),
}))

// The page, the body and the loading bar of Nuxt would otherwise paint over the scene
useHead({ htmlAttrs: { class: 'overlay-html' } })

// The stream would keep showing the data from before a restore, so it waits for the server and reloads, as the hall's
// screen does. OBS reloads the source on a scene change as well.
onMounted(() => {
  const unsubscribe = useNuxtApp().$liveUpdates.subscribe(
    LiveUpdateTopic.SERVER_RESTART,
    () => {
      void reloadWhenServerIsBack()
    },
  )
  onBeforeUnmount(unsubscribe)
})
</script>

<style lang="scss">
html.overlay-html,
html.overlay-html body {
  background: transparent !important;
}

html.overlay-html .nuxt-loading-indicator {
  display: none !important;
}
</style>

<style lang="scss" scoped>
// Vuetify paints the application with the background of its theme
.overlay-layout {
  background: transparent !important;
  color: rgb(var(--v-theme-on-background));
  cursor: none;
}

.overlay-layout__main {
  background: transparent;
}

// a pixel size that fits the scene is set with ?scale=
.overlay-layout__scaled {
  zoom: var(--overlay-scale, 1);
}
</style>
