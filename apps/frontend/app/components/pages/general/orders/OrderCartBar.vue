<template>
  <VSheet
    class="order-cart-bar"
    elevation="4"
    rounded
    data-testid="order-cart-bar"
  >
    <!-- Polite, so a screen reader hears the new count after every add without losing its place. -->
    <span
      class="order-cart-bar__summary"
      aria-live="polite"
      data-testid="order-cart-bar-summary"
    >
      <template v-if="isAnnounced">
        {{ $t('pages.orders.cartBar.summary', { count }) }}
        ·
        <strong>{{ $n(cartTotal(rows) / 100, 'currency') }}</strong>
      </template>
    </span>
    <VBtn
      color="primary"
      variant="flat"
      data-testid="order-cart-bar-show"
      @click="$emit('show')"
    >
      {{ $t('pages.orders.cartBar.show') }}
    </VBtn>
  </VSheet>
</template>

<script lang="ts" setup>
import { type CartRow, cartTotal } from '~/utils/orderCart'

interface Props {
  rows: readonly CartRow[]
}

const props = defineProps<Props>()
defineEmits<{
  // The attendee wants to see the cart, which sits above the offer.
  show: []
}>()

// The bar appears with the first add, and a screen reader announces only what changes in a live region that is
// already there, so the region comes up empty and gets its text once it is mounted.
const isAnnounced = ref(false)
onMounted(() => {
  isAnnounced.value = true
})

// The pieces in the cart, so two colas count as two.
const count = computed(() =>
  props.rows.reduce((sum, row) => sum + row.quantity, 0),
)
</script>

<style lang="scss" scoped>
.order-cart-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 8px 16px;
}

.order-cart-bar__summary {
  overflow-wrap: anywhere;
}
</style>
