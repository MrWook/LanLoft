import type { ComputedRef, Ref } from 'vue'
import useTimeZone from '~/composables/useTimeZone'
import { withCurrentPrices } from '~/utils/orderDiscounts'
import useServerClock, {
  type ServerClock,
} from '~/composables/utils/useServerClock'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'

// The loaded offer at the prices of the current moment, checked again every few seconds: a discount's window starts
// and ends by the clock, which no live update announces, so the shop and the counter work the prices out again on
// every tick
export default function useCurrentOffer(
  catalog: Readonly<Ref<OrderCatalogPayload>>,
  // The page's clock, which the shop status shares, so both follow the server's time the offer carries
  clock: ServerClock = useServerClock(),
): ComputedRef<OrderCatalogPayload> {
  const { timeZone } = useTimeZone()
  // Attendee PCs often have a wrong clock, and the server checks an order against its own, so a device that is behind
  // would show a discount that has already ended. The watch is synchronous, so the offset is taken the moment the offer
  // arrives, not when the page renders it. An offer that never arrived carries no moment and leaves the device's clock.
  watch(
    () => catalog.value.serverNow,
    (serverNow) => {
      clock.sync(serverNow)
    },
    { immediate: true, flush: 'sync' },
  )
  return computed(() =>
    withCurrentPrices(catalog.value, clock.now.value, timeZone.value),
  )
}
