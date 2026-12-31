import type { ComputedRef, Ref } from 'vue'
import useTimeZone from '~/composables/useTimeZone'
import { withCurrentPrices } from '~/utils/orderDiscounts'
import pollInterval from '~/utils/pollInterval'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'

// The loaded offer at the prices of the current minute: a discount's window starts and ends by the clock, which no
// live update announces, so the shop and the counter work the prices out again on every tick
export default function useCurrentOffer(
  catalog: Readonly<Ref<OrderCatalogPayload>>,
): ComputedRef<OrderCatalogPayload> {
  const { timeZone } = useTimeZone()
  const now = useNow({
    scheduler: (callback) => useIntervalFn(callback, pollInterval),
  })
  return computed(() =>
    withCurrentPrices(catalog.value, now.value, timeZone.value),
  )
}
