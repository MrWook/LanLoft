<template>
  <section
    v-if="svg"
    class="screen-qr"
    :class="`screen-qr--${size}`"
    data-testid="screen-qr"
  >
    <!-- the library's own markup of a code made here, no text of a visitor goes into it -->
    <!-- eslint-disable vue/no-v-html -->
    <div
      class="screen-qr__code"
      role="img"
      :aria-label="target.label"
      data-testid="screen-qr-code"
      v-html="svg"
    />
    <!-- eslint-enable vue/no-v-html -->
    <template v-if="size === 'panel'">
      <p class="screen-qr__line" data-testid="screen-qr-line">
        {{
          $t(
            target.isSignUp
              ? 'pages.screen.qrSignUp'
              : 'pages.screen.qrOpenLanLoft',
          )
        }}
      </p>
      <p class="screen-qr__address" data-testid="screen-qr-address">
        {{ target.label }}
      </p>
    </template>
  </section>
</template>

<script lang="ts" setup>
import QRCode from 'qrcode'
import useSettings from '~/composables/useSettings'
import screenQrTarget from '~/utils/screenQrTarget'

interface Props {
  // the panel of the rotation, or the small code in the corner of every panel
  size: 'panel' | 'corner'
}

defineProps<Props>()

const { settings } = useSettings()

// The origin is known in the browser only, so the server renders nothing that the hydrated page would replace.
const origin = ref('')
const target = computed(() =>
  screenQrTarget(origin.value, settings.value.config.selfRegistration),
)

const svg = ref('')
onMounted(() => {
  origin.value = window.location.origin
})
// The sign-up may close while the screen runs, so the code follows the target. A slower answer of an older target must
// not overwrite a newer one.
watch(
  target,
  async (current) => {
    if (origin.value === '') {
      return
    }
    const generated = await QRCode.toString(current.url, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
    })
    if (current === target.value) {
      svg.value = generated
    }
  },
  { immediate: true },
)
</script>

<style lang="scss" scoped>
.screen-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.screen-qr__code {
  // no line box below the SVG; the code's own quiet zone is white, so it scans on any theme
  line-height: 0;

  :deep(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.screen-qr--panel {
  justify-content: safe center;
  gap: 2vh;
  height: 100%;

  .screen-qr__code {
    // never wider than the screen, a portrait one has more height than width
    width: min(60vh, 90%);
    aspect-ratio: 1;
  }
}

.screen-qr__line {
  font-size: max(1.5rem, min(3.4vw, 6vh));
  font-weight: 700;
  text-align: center;
}

.screen-qr__address {
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(2vw, 3.6vh));
  text-align: center;
  overflow-wrap: anywhere;
}

// a white tile, so the code scans on the dark theme as well
.screen-qr--corner {
  width: var(--qr-corner);
  height: var(--qr-corner);
  padding: 1vh;
  background: #fff;
  border-radius: 1vh;

  .screen-qr__code {
    width: 100%;
    height: 100%;
  }
}
</style>
