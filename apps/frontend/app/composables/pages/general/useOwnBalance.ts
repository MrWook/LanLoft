import { effectScope, onScopeDispose, type EffectScope } from 'vue'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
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

// What the followers of one app share and the payload must not carry: the load in flight and the one subscription.
// Keyed by the Nuxt app, so two requests on the server never share them.
interface Pending {
  userId: number
  promise: Promise<void>
  // Set by a load asked for while the request is on its way, since that request may have read the balance before the
  // change the load was asked for.
  isStale: boolean
}

interface Following {
  pending: Pending | null
  followers: number
  scope: EffectScope | null
}

const followings = new WeakMap<object, Following>()

const getFollowing = (nuxtApp: object): Following => {
  let following = followings.get(nuxtApp)
  if (!following) {
    following = { pending: null, followers: 0, scope: null }
    followings.set(nuxtApp, following)
  }
  return following
}

// The balance of the viewer, shared by the header chip and the block on the home page: they read one state and
// share one request. Whoever follows it (components only) keeps it up to date. The state is tagged with the user it
// belongs to, so a viewer never sees the balance of the previous one.
export default function useOwnBalance() {
  const following = getFollowing(useNuxtApp())
  const { apiBalance, isAllowedToListOwn } = useOrders()
  const { user } = useUser()
  const { menu, isPageActive } = useSettings()
  const state = useState<OwnBalanceState | null>('ownBalance', () => null)

  // Like the orders page: nothing is requested while the viewer may not list orders or an admin switched the page off.
  // Nor while the viewer has to change the password: the backend refuses everything but that change until then, and
  // the toast of that refusal would cover the one of the login.
  const isAvailable = computed(() => {
    return (
      Boolean(user.value.userId) &&
      !user.value.mustChangePassword &&
      isAllowedToListOwn.value &&
      isPageActive(ORDERS_PATH, menu.value)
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
    if (!isAvailable.value || balance.value === null || state.value === null) {
      return false
    }
    const { payload } = state.value
    return payload.hasCard || payload.transactions.length > 0
  })

  const request = async (userId: number) => {
    const payload = await apiBalance()
    // A failed reload keeps what is shown. The viewer may be another one by the time the answer arrives.
    if (payload === null || user.value.userId !== userId) {
      return
    }
    state.value = { userId, payload }
  }

  // The chip, the block and a live update often ask at the same moment, so a load of the same viewer that is still on
  // its way answers all of them. It may have read the balance before the change that asked again, though, so it then
  // requests once more, however many asked meanwhile, and settles only after that.
  const load = async () => {
    const { userId } = user.value
    if (!isAvailable.value || !userId) {
      state.value = null
      return
    }
    if (following.pending?.userId === userId) {
      following.pending.isStale = true
      return following.pending.promise
    }
    // It reads `pending` only after its first await, by when `pending` below is set.
    const requestUntilFresh = async (): Promise<void> => {
      await request(userId)
      // Once a load of another viewer has taken over, a further answer would be dropped anyway.
      if (pending.isStale && following.pending === pending) {
        pending.isStale = false
        await requestUntilFresh()
      }
    }
    const promise = requestUntilFresh().finally(() => {
      if (following.pending === pending) {
        following.pending = null
      }
    })
    const pending: Pending = { userId, promise, isStale: false }
    following.pending = pending
    return pending.promise
  }

  // For whoever needs the viewer's balance but no newer one than it has (a first load, the page rendered on the server,
  // a switched viewer): it joins a load in flight instead of asking for one more, and requests nothing while the state
  // belongs to the viewer, so one live update still makes one request.
  const loadMissing = async () => {
    const { userId } = user.value
    if (following.pending?.userId === userId) {
      return following.pending.promise
    }
    if (state.value?.userId !== userId) {
      await load()
    }
  }

  // Every follower keeps the balance up to date, but one subscription serves all of them: a subscription per
  // component would load once per component on every message, and poll once per component while the connection is
  // down. It lives in a scope of its own, so it outlasts the follower that started it, and ends with the last one.
  const subscribe = () => {
    const leader = useOwnBalance()
    useLiveUpdates([LiveUpdateTopic.ORDERS], leader.load)
    // Logging in and out happens without a reload: the old balance goes at once, in case loading the next fails.
    watch([() => user.value.userId, leader.isAvailable], () => {
      state.value = null
      void leader.loadMissing()
    })
  }

  const follow = () => {
    // The server renders once, so there is nothing to keep up to date.
    if (import.meta.server) {
      return
    }
    following.followers += 1
    if (!following.scope) {
      following.scope = effectScope(true)
      following.scope.run(subscribe)
    }
    onScopeDispose(() => {
      following.followers -= 1
      if (following.followers === 0) {
        following.scope?.stop()
        following.scope = null
      }
    })
    onMounted(() => {
      void loadMissing()
    })
  }

  return { balance, isShown, isAvailable, load, loadMissing, follow }
}
