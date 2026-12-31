<template>
  <ul class="order-lines" data-testid="order-lines">
    <li v-for="line in lines" :key="line.id" data-testid="order-line">
      <span data-testid="order-line-name">
        {{ line.quantity }}× {{ line.name }}
      </span>
      <!-- a line is a bundle when it holds contents, also once its bundle was deleted -->
      <ul v-if="line.contents" class="order-lines__contents">
        <li
          v-for="content in line.contents"
          :key="content.itemId"
          data-testid="order-line-content"
        >
          {{ content.quantity }}× {{ content.name }}
        </li>
      </ul>
    </li>
  </ul>
</template>

<script lang="ts" setup>
import type { OrderLine } from '@repo/shared/src/api/general/orders/orderList.schema'

interface Props {
  lines: OrderLine[]
}

defineProps<Props>()
</script>

<style lang="scss" scoped>
.order-lines,
.order-lines__contents {
  margin: 0;
  padding: 0;
  list-style: none;
}

.order-lines__contents {
  margin: 2px 0 6px 16px;
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
