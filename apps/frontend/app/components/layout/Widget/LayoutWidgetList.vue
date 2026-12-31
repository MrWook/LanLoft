<template>
  <LayoutWidget :enable-header="false" data-testid="layout-widget-list">
    <template #widget-content>
      <template v-for="(item, index) in items" :key="String(item[itemKey])">
        <VDivider v-if="index > 0" />
        <div class="widget-list-entry" data-testid="layout-widget-list-entry">
          <slot :item="item" :index="index" />
        </div>
      </template>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup generic="Item extends object">
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'

interface Props {
  items: Item[]
  // the property that identifies an entry, e.g. its id
  itemKey: keyof Item
}

defineProps<Props>()
defineSlots<{ default(props: { item: Item; index: number }): unknown }>()
</script>

<style lang="scss" scoped>
// All entries share one neutral card, divided by lines, instead of a card per entry in alternating colours
.widget-list-entry {
  padding-block: 12px;

  &:first-child {
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }
}
</style>
