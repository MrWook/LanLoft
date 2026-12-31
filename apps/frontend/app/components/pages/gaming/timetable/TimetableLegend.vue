<template>
  <ul
    :aria-label="$t('pages.timetable.legend.label')"
    class="timetable-legend"
    data-testid="timetable-legend"
  >
    <li v-for="(color, status) in timetableEventColors" :key="status">
      <!-- looks like a small event, with the same color and text color -->
      <VChip
        :color="color"
        :data-testid="`timetable-legend-${status}`"
        label
        size="small"
        variant="flat"
      >
        {{ $t(`pages.timetable.legend.${status}`) }}
      </VChip>
    </li>
  </ul>
</template>

<script lang="ts" setup>
import timetableEventColors from '~/components/pages/gaming/timetable/timetableEventColors'
</script>

<style lang="scss" scoped>
.timetable-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
}
</style>
