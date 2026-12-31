<template>
  <VChip
    :color="colors[status]"
    size="small"
    variant="tonal"
    data-testid="order-status"
  >
    <template v-if="isLockedOpen" #prepend>
      <!-- decorative: the order says in words that it is being prepared, see OrderCard -->
      <VIcon
        :icon="mdiLockOutline"
        size="small"
        class="mr-1"
        data-testid="order-status-locked"
      />
    </template>
    {{ $t(`pages.orders.status.${status}`) }}
  </VChip>
</template>

<script lang="ts" setup>
import { mdiLockOutline } from '@mdi/js'
import {
  OPEN_ORDER_STATUSES,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  status: OrderStatus
  // the counter has started on the order, which only matters while the order is open
  isLocked: boolean
}

const props = defineProps<Props>()

const isLockedOpen = computed(
  () => props.isLocked && OPEN_ORDER_STATUSES.includes(props.status),
)

const colors: Record<OrderStatus, string | undefined> = {
  [OrderStatus.ORDERED]: 'primary',
  [OrderStatus.READY]: 'success',
  [OrderStatus.DONE]: undefined,
  [OrderStatus.REJECTED]: 'error',
  [OrderStatus.CANCELED]: undefined,
}
</script>
