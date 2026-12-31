import {
  computed,
  effectScope,
  getCurrentScope,
  onScopeDispose,
  watch,
  type EffectScope,
} from 'vue'
import type {
  ChatPresencePayload,
  Presence,
} from '@repo/shared/src/api/general/chat/chat.schema'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'

// One scope per Nuxt app that holds the subscriptions, so the page loads the list once whoever asks, like in
// useOnlineState.
const scopes = new WeakMap<object, EffectScope>()

type PresenceMap = Partial<Record<number, Presence>>

// Who is online, away, playing or offline, with the do-not-disturb mark: the list of the chat's presence route, kept up
// to date by the presence.changed events of the live-updates socket and loaded again after a reconnect. Every dot of
// the app reads from this one map.
const usePresence = () => {
  const presences = useState<PresenceMap>('presence-map', () => ({}))
  const isLoaded = useState('presence-loaded', () => false)
  const users = useState('presence-users', () => 0)
  const nuxtApp = useNuxtApp()
  const { checkPermissionByRouteName } = usePermissions()
  const { user } = useUser()

  // the browser asks, the server renders no dots
  if (!import.meta.server && getCurrentScope()) {
    if (users.value === 0) {
      const scope = effectScope(true)
      scopes.set(nuxtApp, scope)
      scope.run(() => {
        const { $liveUpdates } = nuxtApp

        const load = async () => {
          const payload = await useApiCall<ChatPresencePayload>(
            '/general/chat/presence',
            {},
          )
          if (payload) {
            presences.value = Object.fromEntries(
              payload.presences.map((presence) => [presence.userId, presence]),
            )
            isLoaded.value = true
          }
        }

        // The list is for the holders of the chat, so a login or a change of the rights starts or ends it. Nothing is
        // asked while the viewer has to change the password: the backend refuses everything but that change until
        // then, and the toast of that refusal would cover the one of the login.
        const mayAsk = () =>
          !user.value.mustChangePassword &&
          checkPermissionByRouteName('chatList')

        watch(
          mayAsk,
          (isAllowed) => {
            if (isAllowed) {
              void load()
            } else {
              presences.value = {}
              isLoaded.value = false
            }
          },
          { immediate: true },
        )

        const unsubscribes = [
          $liveUpdates.onChat((event) => {
            if (event.kind !== 'presence.changed') {
              return
            }
            const { userId, state, doNotDisturb } = event
            const next: PresenceMap = {}
            for (const presence of Object.values(presences.value)) {
              if (presence && presence.userId !== userId) {
                next[presence.userId] = presence
              }
            }
            // a user who is not in the list is offline
            if (state !== 'offline') {
              next[userId] = { userId, state, doNotDisturb }
            }
            presences.value = next
          }),
          $liveUpdates.onReconnect(() => {
            // the events of the gap are lost
            if (mayAsk()) {
              void load()
            }
          }),
        ]
        onScopeDispose(() => {
          unsubscribes.forEach((unsubscribe) => {
            unsubscribe()
          })
        })
      })
    }
    users.value += 1
    onScopeDispose(() => {
      users.value -= 1
      if (users.value === 0) {
        scopes.get(nuxtApp)?.stop()
        scopes.delete(nuxtApp)
      }
    })
  }

  // undefined while the list is not there (or the viewer may not see it), so a dot is left out instead of claiming
  // that everyone is offline
  const presenceOf = (userId: number): Presence | undefined => {
    if (!isLoaded.value) {
      return undefined
    }
    return (
      presences.value[userId] ?? {
        userId,
        state: 'offline',
        doNotDisturb: false,
      }
    )
  }

  // everyone who is not offline: the chat counts a user who is away or playing as online too
  const onlineIds = computed(
    () =>
      new Set(
        Object.values(presences.value).flatMap((presence) =>
          presence && presence.state !== 'offline' ? [presence.userId] : [],
        ),
      ),
  )

  return { presenceOf, onlineIds }
}

export default usePresence
