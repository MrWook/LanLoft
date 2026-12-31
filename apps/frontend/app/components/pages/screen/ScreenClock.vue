<template>
  <div class="screen-clock" :class="{ 'screen-clock--large': large }">
    <span
      class="screen-clock__time arena-numerals"
      data-testid="screen-clock-time"
    >
      {{ format(now, 'HH:mm', { in: inTimeZone }) }}
    </span>
    <span class="screen-clock__date" data-testid="screen-clock-date">
      {{ $d(now, 'weekDayShort') }}
    </span>
  </div>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import useTimeZone from '~/composables/useTimeZone'

interface Props {
  now: Date
  // the clock of the idle screen, the one in the corner stays small
  large?: boolean
}

withDefaults(defineProps<Props>(), {
  large: false,
})

const { inTimeZone } = useTimeZone()
</script>

<style lang="scss" scoped>
.screen-clock {
  display: inline-flex;
  align-items: baseline;
  gap: 0.6em;
  color: rgb(var(--v-theme-primary));
  font-size: clamp(1.25rem, 2.2vw, 3rem);
}

.screen-clock__date {
  color: rgb(var(--v-theme-dim));
  font-size: 0.55em;
  text-transform: uppercase;
}

.screen-clock--large {
  flex-direction: column;
  align-items: center;
  font-size: clamp(5rem, 22vw, 28rem);
  line-height: 1;
}
</style>
