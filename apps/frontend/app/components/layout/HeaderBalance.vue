<template>
  <VChip
    v-if="isShown && balance !== null"
    nuxt
    to="/general/orders"
    :aria-label="`${$t('pages.weekend.balance')}: ${$n(balance / 100, 'currency')}`"
    :title="$t('pages.weekend.balance')"
    data-testid="header-balance"
  >
    {{ $n(balance / 100, 'currency') }}
  </VChip>
</template>

<script lang="ts" setup>
import useOwnBalance from '~/composables/pages/general/useOwnBalance'

const { balance, isShown, follow, loadMissing } = useOwnBalance()
follow()
// Rendered on the server along with the page, so the chip is there from the first paint instead of pushing the
// header's search aside after the load. It joins the load of the home page's weekend block rather than adding one.
onServerPrefetch(loadMissing)
</script>
