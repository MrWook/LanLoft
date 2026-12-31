<template>
  <div class="livestream-player" data-testid="livestream-player">
    <!-- a new key starts the player over, after the stream was unreachable -->
    <VVideo
      :key="attempt"
      ref="player"
      v-model:error="error"
      v-model:playing="playing"
      v-model:volume="volume"
      :eager="autoplay || attempt > 0"
      :autoplay="autoplay"
      :muted="autoplay"
      :max-width="maxWidth"
      class="mx-auto"
      theme="dark"
      hide-progress-bar
      @loaded="onLoaded"
      @play="jumpToLive"
      @ended="error = true"
    >
      <!-- flv.js feeds the video element, it needs no source of its own -->
      <template #sources />
      <template #error>
        <div class="livestream-player-message">
          <VIcon :icon="mdiVideoOff" />
          <p>
            {{
              $t(
                isSupported
                  ? 'pages.livestream.offline'
                  : 'pages.livestream.notSupported',
              )
            }}
          </p>
          <!-- nobody presses a button on the big screen, its page moves on instead -->
          <VBtn
            v-if="isSupported && !autoplay"
            :prepend-icon="mdiRefresh"
            variant="tonal"
            @click="retry"
          >
            {{ $t('pages.livestream.retry') }}
          </VBtn>
        </div>
      </template>
    </VVideo>
  </div>
</template>

<script lang="ts" setup>
import { mdiRefresh, mdiVideoOff } from '@mdi/js'
import type FlvJs from 'flv.js'
import { VVideo } from 'vuetify/components/VVideo'

interface Props {
  // the FLV stream, e.g. OBS streaming to an RTMP server that serves it as HTTP-FLV
  url: string
  // starts without a press on play, which browsers only allow for a muted video, e.g. on the big screen
  autoplay?: boolean
  // as wide as the page, but never higher than the window below the header
  maxWidth?: string
}

const props = withDefaults(defineProps<Props>(), {
  autoplay: false,
  maxWidth: 'calc((100dvh - 200px) * 16 / 9)',
})
const emit = defineEmits<{ offline: [] }>()
// how far a resumed stream may lag behind before it jumps back to live, and where it lands, in seconds
const maxDelay = 3
const liveDelay = 1

const player = ref<InstanceType<typeof VVideo>>()
const attempt = ref(0)
const error = ref(false)
const playing = ref(false)
// VVideo starts muted otherwise
const volume = ref(100)
const isSupported = ref(true)

let flvPlayer: FlvJs.Player | null = null

// the big screen leaves an offline stream out of its rotation for a while instead of showing the message
watch(error, (isOffline) => {
  if (isOffline) {
    emit('offline')
  }
})

const stop = () => {
  flvPlayer?.destroy()
  flvPlayer = null
}

const start = async (element: HTMLVideoElement) => {
  // flv.js needs the browser while it is imported, and only this page needs it
  const { default: flvjs } = await import('flv.js')
  // started over or left while flv.js was loading
  if (player.value?.video !== element) {
    return
  }
  if (!flvjs.getFeatureList().mseLiveFlvPlayback) {
    isSupported.value = false
    error.value = true
    return
  }
  flvjs.LoggingControl.applyConfig({
    enableInfo: false,
    enableDebug: false,
    enableVerbose: false,
  })
  flvPlayer = flvjs.createPlayer(
    { type: 'flv', isLive: true, url: props.url },
    // plays what arrives right away and drops what has been played, a live stream never ends
    { enableStashBuffer: false, autoCleanupSourceBuffer: true },
  )
  // e.g. while nobody streams, the server has no stream at the url
  flvPlayer.on(flvjs.Events.ERROR, () => {
    error.value = true
  })
  flvPlayer.attachMediaElement(element)
  flvPlayer.load()
}

// VVideo adds its video element once the viewer pressed play, so only those who watch load the stream. An autoplaying
// player renders it at once (see eager), as VVideo's own autoplay does not run with the app's ssr option.
watch(
  () => player.value?.video,
  (element) => {
    stop()
    if (element) {
      void start(element)
    }
  },
)

onBeforeUnmount(stop)

// the stream goes on while it is paused, so it resumes where the stream is now
const jumpToLive = (event: Event) => {
  const element = event.target as HTMLVideoElement
  const { buffered } = element
  if (buffered.length === 0) {
    return
  }
  const live = buffered.end(buffered.length - 1)
  if (live - element.currentTime > maxDelay) {
    element.currentTime = live - liveDelay
  }
}

const retry = () => {
  error.value = false
  attempt.value++
}

// A new url in the settings starts a loaded or failed player over on the new stream, which the big screen has no retry
// button for. A player nobody pressed play on yet reads the new url once they do.
watch(
  () => props.url,
  () => {
    if (isSupported.value && (flvPlayer !== null || error.value)) {
      retry()
    }
  },
)

// a player that started over plays right away, the viewer pressed play before, and so does one that autoplays
const onLoaded = () => {
  if (props.autoplay || attempt.value > 0) {
    playing.value = true
  }
}
</script>

<style lang="scss" scoped>
.livestream-player {
  :deep(.v-video__content) {
    background: black;
  }

  // a stream in another aspect ratio gets black bars instead of being cut off
  :deep(.v-video__video) {
    object-fit: contain;
  }
}

.livestream-player-message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 16px;
  text-align: center;
}
</style>
