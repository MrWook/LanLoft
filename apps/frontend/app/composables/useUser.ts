import {
  resetHomeLayoutState,
  useHomeLayoutState,
} from '~/utils/homeLayoutState'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import useLeaveRouteIfNotAllowed from '~/composables/utils/useLeaveRouteIfNotAllowed'
import useToast from '~/composables/utils/useToast'
import { useChatPingPreferences } from '~/composables/utils/useChatPing'
import {
  dropPushSubscription,
  forgetNotifications,
} from '~/composables/utils/useNotificationOptIn'
import {
  forgetOfflineUser,
  forgetOfflineUserIfKnown,
  switchOfflineUser,
} from '~/utils/offlineCache'
import type {
  LoginBodySchema,
  LoginPayloadSchema,
  PermissionsTypebox,
} from '@repo/shared/src/api/authenticate/login.schema'
import type { LogoutPayloadSchema } from '@repo/shared/src/api/authenticate/logout.schema'
import type { MePayloadSchema } from '@repo/shared/src/api/authenticate/me.schema'
import { MeStatus } from '@repo/shared/src/api/authenticate/meTypes'
import type {
  ViewAsBodySchema,
  ViewAsGroup,
  ViewAsPayloadSchema,
} from '@repo/shared/src/api/authenticate/viewAs.schema'
import type {
  RegisterBodySchema,
  RegisterPayloadSchema,
} from '@repo/shared/src/api/authenticate/register.schema'
import type {
  ChangePasswordBodySchema,
  ChangePasswordPayloadSchema,
} from '@repo/shared/src/api/profile/changePassword.schema'

// A guest may not open it, though no menu entry guards it
export const PROFILE_PATH = '/profile'

export interface User {
  username: string | null
  userId: number | null
  // this is an iso date string
  exp: string | null
  isLoggedIn: boolean
  // the password was set by someone else, the backend refuses everything but its change until then
  mustChangePassword: boolean
  // only a super user may make another user one
  isSuper: boolean
  // the group an admin views the app as, null without a view
  viewAs: ViewAsGroup | null
  permissions: PermissionsTypebox
}

export default () => {
  const user = useState<User>('user', () => {
    return {
      username: null,
      userId: null,
      exp: null,
      isLoggedIn: false,
      mustChangePassword: false,
      isSuper: false,
      viewAs: null,
      permissions: [],
    }
  })

  // these are captured here, since useState needs the Nuxt context, which is gone on the server after an await
  const homeLayoutState = useHomeLayoutState()
  const gameFollows = useState<readonly string[]>('gameFollows', () => [])
  const gameFollowsLoadFailed = useState('gameFollowsLoadFailed', () => false)
  const gameFollowsCatalog = useState<readonly unknown[]>(
    'gameFollowsCatalog',
    () => [],
  )
  const chatPingPreferences = useChatPingPreferences()

  const resetState = () => {
    user.value.exp = null
    user.value.username = null
    user.value.userId = null
    user.value.isLoggedIn = false
    user.value.mustChangePassword = false
    user.value.isSuper = false
    user.value.viewAs = null
    user.value.permissions = []
    // The next user of the tab must not see the follows of this one, not even after a failed load.
    gameFollows.value = []
    gameFollowsLoadFailed.value = false
    gameFollowsCatalog.value = []
    // The chat's blip follows the mute and quiet hours of these preferences, which belong to this user only.
    chatPingPreferences.value = null
    resetHomeLayoutState(homeLayoutState)
  }

  const checkExpiration = (date?: string | null) => {
    if (!date) {
      return false
    }
    return new Date() >= new Date(date)
  }

  // The live-updates socket carries the cookie of the time it opened, so it opens again once a session began or ended,
  // or the chat events would go on following the old user. The server has no socket.
  const renewSocket = () => {
    if (import.meta.server) {
      return
    }
    useNuxtApp().$liveUpdates.reconnect()
  }

  // The route middleware runs on a navigation only, so after a logout the open page would keep the data of the user
  // who left (their direct messages, an admin's user list) on screen for whoever uses the browser next. A page a guest
  // may not open goes home; the profile has no menu entry, so it is checked by its path, lower-cased like the menu's.
  // The server renders the page after its checks, which see the reset user already. Resolves whether it left.
  const leaveRouteOfUser = (
    currentRoute: ReturnType<typeof useRouter>['currentRoute'],
    checkIfRouteIsAllowed: ReturnType<
      typeof usePermissions
    >['checkIfRouteIsAllowed'],
  ) => {
    if (import.meta.server) {
      return false
    }
    const { path } = currentRoute.value
    if (path.toLowerCase() === PROFILE_PATH || !checkIfRouteIsAllowed(path)) {
      void navigateTo('/')
      return true
    }
    return false
  }

  // A page that stays open across a login or a logout shows what the server answered the previous session (the own
  // team of the start page, the counts and the agent of the downloads), so its data is loaded again for the new one.
  // The server renders for its request only, and a session that must change the password is sent to the profile, where
  // every other route refuses it.
  const refreshPageOfSession = async (
    nuxtApp: ReturnType<typeof useNuxtApp>,
  ) => {
    if (import.meta.server || user.value.mustChangePassword) {
      return
    }
    await nuxtApp.runWithContext(() => refreshNuxtData())
  }

  const logout = async () => {
    const apiConfig = {
      route: '/authenticate/logout',
      method: 'post' as const,
    }
    // Grabbed before the first await, on the server the Nuxt context is gone after it. The router's route and not
    // useRoute, which warns when the auth middleware logs out an expired session and would read the page's route there.
    const nuxtApp = useNuxtApp()
    const { currentRoute } = useRouter()
    const { checkIfRouteIsAllowed } = usePermissions()

    // the push subscription is deleted on the server while the session still exists
    const wasLoggedIn = user.value.isLoggedIn
    const hasSession = wasLoggedIn && !checkExpiration(user.value.exp)
    if (hasSession) {
      await forgetNotifications()
    }
    await useApiCall<LogoutPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
      },
      'logout',
    )
    // The state is reset even when the request failed: the session may already be gone (logged out in another tab),
    // and a cookie that survived restores it with the next checkUser.
    resetState()
    renewSocket()
    const hasLeft = leaveRouteOfUser(currentRoute, checkIfRouteIsAllowed)
    // The cached pages are rendered for this user, the next one on the browser must not open them offline.
    await forgetOfflineUser()
    // A session that is already gone or expired (the one of checkUser and of the auth middleware, which does not wait
    // for the logout) has nothing to delete the subscription with, so the browser only drops it, or the next user on it
    // would get this one's pushes. It runs after the request, which needs the Nuxt context an await before it would
    // lose on the server.
    if (wasLoggedIn && !hasSession) {
      await forgetNotifications(false)
    }
    // Last, so the cached pages of the user are gone before the page loads the guest's data.
    if (!hasLeft) {
      await refreshPageOfSession(nuxtApp)
    }
  }

  // The server ended the session itself (the account is deleted), so there is nothing to log out of, and the browser
  // only drops the subscription, like for any session that is gone.
  const forgetAccount = async () => {
    resetState()
    await forgetOfflineUser()
    await forgetNotifications(false)
  }

  const checkUser = async () => {
    const apiConfig = {
      route: '/authenticate/me',
      method: 'post' as const,
    }

    // grab the app before the first await, on the server the Nuxt context is gone after it
    const nuxtApp = useNuxtApp()
    const headers = useRequestHeaders(['cookie'])
    // 'authenticate.me' has no texts, so the check (also run on every PERMISSIONS update) shows no success toast
    const response = await useApiCall<MePayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
        headers,
      },
      'authenticate.me',
    )
    if (!response) {
      return false
    }
    // the session ended elsewhere, e.g. a logout in another tab, so this tab must not stay logged in
    if (response.status === MeStatus.NOT_LOGGED_IN) {
      resetState()
      // The session may have ended while the browser was closed, so the stored user id says whether pages of a user
      // are left. A guest's load has none and must keep the pages the worker just cached.
      await nuxtApp.runWithContext(() => forgetOfflineUserIfKnown())
      return false
    }
    if (response.status === MeStatus.INVALID || checkExpiration(response.exp)) {
      // logout reaches useApiCall, which needs the Nuxt context of this request
      await nuxtApp.runWithContext(() => logout())
      return false
    }
    user.value.exp = response.exp ?? null
    user.value.username = response.username ?? null
    user.value.userId = response.userId ?? null
    user.value.permissions = response.permissions
    user.value.mustChangePassword = response.mustChangePassword ?? false
    user.value.isSuper = response.isSuper ?? false
    user.value.viewAs = response.viewAs ?? null
    user.value.isLoggedIn = true

    return true
  }

  // A view changes what the session may do, so `me` is read again (the permissions, and the bar follow it), the socket
  // opens again to carry the cookie with the new view, and the open page leaves for the home page when the view does
  // not hold it, or else loads its data again, as the group would see it. Resolves false when the change was refused.
  const changeViewAs = async (
    method: 'put' | 'delete',
    body?: ViewAsBodySchema,
  ) => {
    // grab the app before the first await, on the server the Nuxt context is gone after it
    const nuxtApp = useNuxtApp()
    const leaveRouteIfNotAllowed = useLeaveRouteIfNotAllowed(nuxtApp)
    const toast = useToast()
    const response = await useApiCall<ViewAsPayloadSchema>(
      '/authenticate/view-as',
      { method, ...(body && { body }) },
      'viewAs',
    )
    if (!response) {
      return false
    }
    const isChecked = await nuxtApp.runWithContext(() => checkUser())
    // The view changed on the server, so the state is read from there. When that failed, the bar and the permissions
    // would show the old view, so the user is told to reload.
    if (!isChecked) {
      toast.error(nuxtApp.$i18n.t('layout.viewAs.checkFailed'))
      return false
    }
    renewSocket()
    const hasLeft = leaveRouteIfNotAllowed()
    if (!hasLeft) {
      await nuxtApp.runWithContext(() => refreshNuxtData())
    }
    return true
  }

  const startViewAs = async (permissionGroupId: number) => {
    return await changeViewAs('put', { permissionGroupId })
  }

  const endViewAs = async () => {
    return await changeViewAs('delete')
  }

  // A subscription in the browser before a login belongs to a session that ended without a logout, e.g. one that
  // expired while the browser was closed, so it goes before the new user's pushes could mix with it.
  const startSession = async (session: LoginPayloadSchema) => {
    await dropPushSubscription()
    await switchOfflineUser(session.userId)
    user.value.exp = session.exp
    user.value.username = session.username
    user.value.userId = session.userId
    user.value.permissions = session.permissions
    user.value.mustChangePassword = session.mustChangePassword
    user.value.isSuper = session.isSuper
    user.value.viewAs = null
    user.value.isLoggedIn = true
    renewSocket()
  }

  const login = async (body: LoginBodySchema) => {
    const apiConfig = {
      route: '/authenticate/login',
      method: 'post' as const,
    }

    // grab the app before the first await, the Nuxt context is gone after it
    const nuxtApp = useNuxtApp()
    const response = await useApiCall<LoginPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
        body,
      },
      'login',
    )
    if (!response) {
      return false
    }
    await startSession(response)
    await refreshPageOfSession(nuxtApp)
    return true
  }

  // Signs up, and logs in when the account needs no approval. Resolves the status of the new account, or null when
  // the sign-up failed. The settings tell beforehand which of the two toasts fits
  const register = async (body: RegisterBodySchema, needsApproval: boolean) => {
    const apiConfig = {
      route: '/authenticate/register',
      method: 'post' as const,
    }

    // grab the app before the first await, the Nuxt context is gone after it
    const nuxtApp = useNuxtApp()
    const response = await useApiCall<RegisterPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
        body,
      },
      needsApproval ? 'register.pending' : 'register.active',
    )
    if (!response) {
      return null
    }
    if (response.session) {
      await startSession(response.session)
      await refreshPageOfSession(nuxtApp)
    }
    return response.status
  }

  const changePassword = async (body: ChangePasswordBodySchema) => {
    const apiConfig = {
      route: '/profile/password',
      method: 'put' as const,
    }

    // grab the app before the first await, on the server the Nuxt context is gone after it
    const nuxtApp = useNuxtApp()
    const response = await useApiCall<ChangePasswordPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
        body,
      },
      'pages.profile.changePassword',
    )
    if (!response) {
      return false
    }
    user.value.mustChangePassword = false
    // the server set a new cookie with a new expiry, which only /authenticate/me tells
    await nuxtApp.runWithContext(() => checkUser())
    return true
  }

  const isExpired = computed(() => {
    return checkExpiration(user.value.exp)
  })
  return {
    user,
    login,
    register,
    logout,
    forgetAccount,
    checkUser,
    startViewAs,
    endViewAs,
    changePassword,
    isExpired,
  }
}
