<template>
  <div ref="dplayer" class="dplayer"></div>
</template>

<script lang="ts" setup>
import DPlayer from 'dplayer'
import flvjs from 'flv.js'

onMounted(() => {
  // @ts-expect-error
  window.flvjs = flvjs
})
interface DPlayerOptions {
  theme: string
  live: boolean
  video: {
    url: string
    type: string
    autoplay: boolean
  }
}

interface Props {
  options?: DPlayerOptions
}

const props = defineProps<Props>()
const dplayer = ref(null)

const $emit = defineEmits([
  'abort',
  'canplay',
  'canplaythrough',
  'durationchange',
  'emptied',
  'ended',
  'error',
  'loadeddata',
  'loadedmetadata',
  'loadstart',
  'mozaudioavailable',
  'pause',
  'play',
  'playing',
  'progress',
  'ratechange',
  'seeked',
  'seeking',
  'stalled',
  'suspend',
  'timeupdate',
  'volumechange',
  'waiting',
])
watch(
  dplayer,
  (newValue) => {
    if (newValue) {
      const dp = new DPlayer({
        ...props.options,
        container: dplayer.value,
      })
      const { events } = dp
      Object.keys(events).forEach((item) => {
        if (item === 'events') {
          return false
        }
        events[item].forEach((event: any) => {
          // eslint-disable-next-line max-nested-callbacks
          dp.on(event, () => {
            $emit(event)
          })
        })
        return true
      })
    }
  },
  {
    immediate: true,
  },
)
</script>
