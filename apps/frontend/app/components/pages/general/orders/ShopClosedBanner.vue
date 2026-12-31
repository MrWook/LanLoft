<template>
  <VAlert
    type="warning"
    variant="tonal"
    :title="$t('pages.orders.closed.title')"
    data-testid="shop-closed-banner"
  >
    <p v-if="reason" data-testid="shop-closed-reason">
      {{ $t('pages.orders.closed.reason', { reason }) }}
    </p>
    <p v-if="reopensAt" data-testid="shop-closed-reopens">
      {{
        $t('pages.orders.closed.reopensAt', {
          time: $d(reopensAt, 'dateDayTime'),
        })
      }}
    </p>
    <p v-else-if="nextOpening" data-testid="shop-closed-next">
      {{
        $t('pages.orders.closed.nextWindow', {
          time: $d(nextOpening, 'dateDayTime'),
        })
      }}
    </p>
  </VAlert>
</template>

<script lang="ts" setup>
interface Props {
  // why the counter closed the shop, empty without one
  reason: string
  // when the counter expects to reopen
  reopensAt: Date | null
  // the start of the next opening window while the opening hours keep the shop closed
  nextOpening: Date | null
}

defineProps<Props>()
</script>
