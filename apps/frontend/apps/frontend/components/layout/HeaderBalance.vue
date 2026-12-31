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

const { balance, isShown, follow } = useOwnBalance()
follow()
</script>
