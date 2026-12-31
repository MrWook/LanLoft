import { effectScope, onScopeDispose, type EffectScope } from 'vue'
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

// What the followers of one app share and the payload must not carry: the load in flight and the one subscription.
// Keyed by the Nuxt app, so two requests on the server never share them.
interface Following {
  pending: { userId: number; promise: Promise<void> } | null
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
  const { settings, isPageActive } = useSettings()
  const state = useState<OwnBalanceState | null>('ownBalance', () => null)

  // Like the orders page: nothing is requested while the viewer may not list orders or an admin switched the page off.
  // Nor while the viewer has to change the password: the backend refuses everything but that change until then, and
  // the toast of that refusal would cover the one of the login.
  const isAvailable = computed(() => {
    return (
      Boolean(user.value.userId) &&
      !user.value.mustChangePassword &&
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

  const request = async (userId: number) => {
    const payload = await apiBalance()
    // A failed reload keeps what is shown. The viewer may be another one by the time the answer arrives.
    if (payload === null || user.value.userId !== userId) {
      return
    }
    state.value = { userId, payload }
  }

  // The chip, the block and a live update often ask at the same moment, e.g. both for one message, so a load of the
  // same viewer that is still on its way answers all of them
  const load = async () => {
    const { userId } = user.value
    if (!isAvailable.value || !userId) {
      state.value = null
      return
    }
    if (following.pending?.userId === userId) {
      return following.pending.promise
    }
    const promise = request(userId).finally(() => {
      if (following.pending?.promise === promise) {
        following.pending = null
      }
    })
    following.pending = { userId, promise }
    return promise
  }

  // Every follower keeps the balance up to date, but one subscription serves all of them: a subscription per
  // component would load once per component on every message, and poll once per component while the connection is
  // down. It lives in a scope of its own, so it outlasts the follower that started it, and ends with the last one.
  const subscribe = () => {
    const leader = useOwnBalance()
    useLiveUpdates([LiveUpdateTopic.ORDERS], leader.load)
    // Logging in and out happens without a reload: the old balance goes at once, in case loading the next fails
    watch([() => user.value.userId, leader.isAvailable], () => {
      state.value = null
      void leader.load()
    })
  }

  const follow = () => {
    // the server renders once, there is nothing to keep up to date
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
      const { userId } = user.value
      if (
        state.value?.userId !== userId &&
        following.pending?.userId !== userId
      ) {
        void load()
      }
    })
  }

  return { balance, isShown, isAvailable, load, follow }
}
