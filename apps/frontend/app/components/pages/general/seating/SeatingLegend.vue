<template>
  <ul class="seating-legend text-body-2" data-testid="seating-legend">
    <li
      v-for="entry in entries"
      :key="entry"
      class="seating-legend__entry"
      :data-testid="`seating-legend-${entry}`"
    >
      <span
        class="seating-legend__swatch"
        :class="`seating-legend__swatch--${entry}`"
        aria-hidden="true"
      />
      {{ $t(`pages.seating.legend.${entry}`) }}
    </li>
  </ul>
</template>

<script lang="ts" setup>
interface Props {
  // a guest has no seat of their own to look for
  hasOwnSeat: boolean
}

const props = defineProps<Props>()

// the same colours as the chairs of SeatingPlanDrawing
const entries = computed(() => [
  'free' as const,
  'taken' as const,
  ...(props.hasOwnSeat ? ['own' as const] : []),
  'found' as const,
])
</script>

<style lang="scss" scoped>
.seating-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  padding: 0;
  list-style: none;
}

.seating-legend__entry {
  display: flex;
  align-items: center;
  gap: 6px;
}

.seating-legend__swatch {
  width: 16px;
  height: 16px;
  border: 2px solid transparent;
  border-radius: 3px;
}

.seating-legend__swatch--free {
  border-color: rgb(var(--v-theme-success));
  background: rgba(var(--v-theme-success), 0.14);
}

.seating-legend__swatch--taken {
  background: rgb(var(--v-theme-primary));
}

.seating-legend__swatch--own {
  background: rgb(var(--v-theme-secondary));
}

.seating-legend__swatch--found {
  border: 3px solid rgb(var(--v-theme-info));
}
</style>
