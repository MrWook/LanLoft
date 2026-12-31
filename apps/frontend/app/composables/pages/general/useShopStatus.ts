import useSettings from '~/composables/useSettings'
import pollInterval from '~/utils/pollInterval'
import isShopOpen, {
  nextWindowStart,
} from '@repo/shared/src/api/admin/settings/isShopOpen'

// Whether the attendees can order, from the counter's switch and the opening hours, with the clock of the page so a
// window that starts or ends turns the shop without a reload
export default function useShopStatus() {
  const { settings } = useSettings()
  const now = useNow({
    scheduler: (callback) => useIntervalFn(callback, pollInterval),
  })

  const isOpenBySettings = computed(() => {
    const { shopClosed, shopOpeningHours, timeZone } = settings.value.config
    return isShopOpen({ shopClosed, shopOpeningHours }, now.value, timeZone)
  })

  // The backend refused an order as the shop was closed, which a clock that is off or a switch flipped a moment ago
  // hides from the settings. It lasts until the settings change, an order goes through or a tick finds the shop open by its hours.
  const isRefused = ref(false)
  watch(
    () => {
      const { shopClosed, shopClosedReason, shopReopensAt, shopOpeningHours } =
        settings.value.config
      return [shopClosed, shopClosedReason, shopReopensAt, shopOpeningHours]
    },
    () => {
      isRefused.value = false
    },
  )

  // The settings don't change when a window starts, so a refusal from a clock that was a moment behind would stay. It
  // ends on the first tick that finds the shop open by the settings, as the next order is then worth a try.
  watch(now, () => {
    if (isRefused.value && isOpenBySettings.value) {
      isRefused.value = false
    }
  })

  const isClosed = computed(() => !isOpenBySettings.value || isRefused.value)
  const reason = computed(() =>
    settings.value.config.shopClosed
      ? settings.value.config.shopClosedReason
      : '',
  )
  // the time the counter expects to reopen, as long as it lies ahead
  const reopensAt = computed(() => {
    const { shopClosed, shopReopensAt } = settings.value.config
    if (!shopClosed || shopReopensAt === '') {
      return null
    }
    const date = new Date(shopReopensAt)
    return date.getTime() > now.value.getTime() ? date : null
  })
  // The start of the next window tells when a shop closed by its hours opens, a switched off one waits for the counter
  const nextOpening = computed(() => {
    const { shopClosed, shopOpeningHours, timeZone } = settings.value.config
    return shopClosed
      ? null
      : nextWindowStart(shopOpeningHours, now.value, timeZone)
  })

  return {
    isClosed,
    reason,
    reopensAt,
    nextOpening,
    markRefused: () => {
      isRefused.value = true
    },
    clearRefused: () => {
      isRefused.value = false
    },
  }
}
