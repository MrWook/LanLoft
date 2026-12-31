import { type OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useOrders from '~/composables/pages/general/useOrders'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'

const ORDERS_PATH = '/general/orders'

interface OwnBalanceState {
  userId: number
  payload: OwnBalancePayload
}

// The balance of the viewer, shared by the header chip and the block on the home page: they read one state and
// share one request. Whoever follows it (components only) keeps it up to date. The state is tagged with the user it
// belongs to, so a viewer never sees the balance of the previous one.
export default function useOwnBalance() {
  const { apiBalance, isAllowedToListOwn } = useOrders()
  const { user } = useUser()
  const { settings, isPageActive } = useSettings()
  const state = useState<OwnBalanceState | null>('ownBalance', () => null)

  // Like the orders page: nothing is requested while the viewer may not list orders or an admin switched the page off
  const isAvailable = computed(() => {
    return (
      Boolean(user.value.userId) &&
      isAllowedToListOwn.value &&
      isPageActive(ORDERS_PATH, settings.value.menu)
    )
  })

  const balance = computed(() => {
    return state.value !== null && state.value.userId === user.value.userId
      ? state.value.payload.balance
      : null
  })

  // A balance without a card and without a booking has nothing to show. Deciding it here spares the catalog request
  // that the orders page makes for the same question.
  const isShown = computed(() => {
    if (!isAvailable.value || balance.value === null) {
      return false
    }
    const { payload } = state.value!
    return payload.hasCard || payload.transactions.length > 0
  })

  const load = async () => {
    const { userId } = user.value
    if (!isAvailable.value || !userId) {
      state.value = null
      return
    }
    const payload = await apiBalance()
    // A failed reload keeps what is shown. The viewer may be another one by the time the answer arrives.
    if (payload === null || user.value.userId !== userId) {
      return
    }
    state.value = { userId, payload }
  }

  const follow = () => {
    onMounted(() => {
      if (state.value?.userId !== user.value.userId) {
        void load()
      }
    })
    useLiveUpdates([LiveUpdateTopic.ORDERS], load)
    // Logging in and out happens without a reload: the old balance goes at once, in case loading the next fails
    watch([() => user.value.userId, isAvailable], () => {
      state.value = null
      void load()
    })
  }

  return { balance, isShown, load, follow }
}
