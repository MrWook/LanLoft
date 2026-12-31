<template>
  <section v-if="shown" class="screen-sponsors">
    <h2 class="screen-sponsors__label">{{ $t('pages.screen.sponsors') }}</h2>
    <div class="screen-sponsors__stage">
      <img
        v-if="shown.logoUrl"
        :key="shown.id"
        :src="sponsorLogoUrl(shown.logoUrl)"
        :alt="shown.name"
        class="screen-sponsors__logo"
        data-testid="screen-sponsor-logo"
      />
      <p v-else class="screen-sponsors__name" data-testid="screen-sponsor-name">
        {{ shown.name }}
      </p>
    </div>
  </section>
</template>

<script lang="ts" setup>
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import sponsorLogoUrl from '~/utils/sponsorLogoUrl'

interface Props {
  sponsors: SponsorEntry[]
  // the seconds a panel stays on show
  screenInterval: number
  // The page remounts the panel every slot and keeps the position, so a slot starts with the sponsor after the last one
  // shown. Else the sponsors beyond the first few never show when the panel's time is shorter than the list needs.
  lastShownIndex?: number
}

const props = withDefaults(defineProps<Props>(), { lastShownIndex: -1 })

const emit = defineEmits<{ shown: [index: number] }>()

const MIN_SECONDS = 3

// One sponsor at a time, and all of them within the panel's time, but none for less than a few seconds.
const switchMs = computed(
  () =>
    Math.max(
      MIN_SECONDS,
      props.screenInterval / Math.max(1, props.sponsors.length),
    ) * 1000,
)

// An index instead of the sponsor itself: a list update that removes the shown one leaves the index on the next one.
const index = ref(props.lastShownIndex + 1)
watch(
  index,
  (value) => {
    emit('shown', value)
  },
  { immediate: true },
)
const shown = computed<SponsorEntry | null>(() => {
  const { length } = props.sponsors
  return length ? props.sponsors[index.value % length] : null
})

// restarts when the time per sponsor changes, so a new interval applies at once
useIntervalFn(() => {
  index.value += 1
}, switchMs)
</script>

<style lang="scss" scoped>
.screen-sponsors {
  display: flex;
  flex-direction: column;
  gap: 4vh;
  height: 100%;
  width: 100%;
}

.screen-sponsors__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-sponsors__stage {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: safe center;
  min-height: 0;
}

.screen-sponsors__logo {
  box-sizing: border-box;
  max-width: 80%;
  max-height: 70vh;
  // A light plate, as a logo is mostly made for paper: a dark one would vanish on the dark screen. Light logos stay
  // readable on it as well, a logo meant for a dark ground can come with its own background.
  padding: max(1rem, min(2vw, 3.6vh));
  border-radius: 1vh;
  background: #fff;
  object-fit: contain;
}

.screen-sponsors__name {
  margin: 0;
  font-size: max(2.5rem, min(8vw, 14.2vh));
  font-weight: 700;
  line-height: 1.1;
  text-align: center;
  overflow-wrap: anywhere;
}
</style>
