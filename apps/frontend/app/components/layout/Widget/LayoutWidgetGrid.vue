<template>
  <div class="widget-grid" data-testid="layout-widget-grid">
    <slot />
  </div>
</template>

<script lang="ts" setup></script>

<style lang="scss" scoped>
// As many widgets per row as fit next to each other with their min-width (see LayoutWidget.vue).
// The columns of VCol depend on the width of the viewport instead, which leaves less room
// next to the sidebar than the widgets need, so they overlapped.
.widget-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  // the gutter of a VRow with density comfortable
  gap: 16px;
}
</style>
