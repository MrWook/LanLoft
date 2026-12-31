import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MeStatus } from '@repo/shared/src/api/authenticate/meTypes'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import useApiCall from '~/composables/utils/useApiCall'
import {
  dropPushSubscription,
  forgetNotifications,
} from '~/composables/utils/useNotificationOptIn'
import { getReconnectSpy } from '~~/tests/utils/liveUpdates'
import useUser from './useUser'

vi.mock('~/composables/utils/useApiCall')
// the menu decides which routes the permissions open, the specs of usePermissions cover it
const checkIfRouteIsAllowed = vi.hoisted(() => vi.fn(() => true))
vi.mock('~/composables/usePermissions', () => ({
  default: () => ({ checkIfRouteIsAllowed }),
}))
vi.mock('~/composables/utils/useNotificationOptIn', () => ({
  dropPushSubscription: vi.fn(),
  forgetNotifications: vi.fn(),
}))

const permissions = ['usersEdit']
const loggedInUser = {
  username: 'admin',
  userId: 1,
  exp: '2026-10-16T12:00:00.000Z',
  isLoggedIn: true,
  mustChangePassword: false,
  isSuper: false,
  viewAs: null,
  permissions,
}
const loggedOutUser = {
  username: null,
  userId: null,
  exp: null,
  isLoggedIn: false,
  mustChangePassword: false,
  isSuper: false,
  viewAs: null,
  permissions: [],
}

const cacheDelete = vi.fn<(name: string) => Promise<boolean>>()
const storage = new Map<string, string>()

describe('useUser', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-15T12:00:00.000Z'))
    cacheDelete.mockReset().mockResolvedValue(true)
    storage.clear()
    vi.stubGlobal('caches', { delete: cacheDelete })
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should start logged out', () => {
    expect(useUser().user.value).toEqual(loggedOutUser)
  })

  describe('login', () => {
    it('should log the user in', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: false,
        permissions,
      })
      const { user, login } = useUser()

      expect(await login({ username: 'admin', password: 'secret' })).toBe(true)

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/login',
        { method: 'post', body: { username: 'admin', password: 'secret' } },
        'login',
      )
      expect(user.value).toEqual(loggedInUser)
    })

    it('should open the live-updates socket again, so it carries the new cookie', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: false,
        permissions,
      })

      await useUser().login({ username: 'admin', password: 'secret' })

      expect(getReconnectSpy()).toHaveBeenCalledOnce()
    })

    it('should load the data of the open page again for the new session', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: false,
        permissions,
      })

      await useUser().login({ username: 'admin', password: 'secret' })

      expect(refreshNuxtData).toHaveBeenCalledOnce()
    })

    // every route but the password change refuses such a session, and the dialog sends it to the profile
    it('should not load the page again for a session that must change the password', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: true,
        isSuper: false,
        permissions,
      })

      await useUser().login({ username: 'admin', password: 'secret' })

      expect(refreshNuxtData).not.toHaveBeenCalled()
    })

    it('should keep the socket when the login failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      await useUser().login({ username: 'admin', password: 'wrong' })

      expect(getReconnectSpy()).not.toHaveBeenCalled()
    })

    it('should keep that the user has to change the password', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: true,
        isSuper: false,
        permissions,
      })
      const { user, login } = useUser()

      await login({ username: 'admin', password: 'secret' })

      expect(user.value.mustChangePassword).toBe(true)
    })

    it('should keep that the user is a super user', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: true,
        permissions,
      })
      const { user, login } = useUser()

      await login({ username: 'admin', password: 'secret' })

      expect(user.value.isSuper).toBe(true)
    })

    // a session that expired while the browser was closed left its subscription, the next user must not get its pushes
    it('should drop the push subscription a previous session left before the session starts', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        username: 'guest',
        userId: 2,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: false,
        permissions,
      })
      let isLoggedInWhenDropped: boolean | undefined
      const { user, login } = useUser()
      vi.mocked(dropPushSubscription).mockImplementation(async () => {
        isLoggedInWhenDropped = user.value.isLoggedIn
      })

      await login({ username: 'guest', password: 'secret' })

      expect(dropPushSubscription).toHaveBeenCalledOnce()
      expect(isLoggedInWhenDropped).toBe(false)
      expect(user.value.userId).toBe(2)
    })

    describe('offline pages', () => {
      const session = (userId: number) => ({
        username: `user${userId}`,
        userId,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: false,
        permissions,
      })

      it('clears them at a login of another user', async () => {
        storage.set('lanloft-last-user', '1')
        vi.mocked(useApiCall).mockResolvedValue(session(2))

        await useUser().login({ username: 'user2', password: 'secret' })

        expect(cacheDelete).toHaveBeenCalledExactlyOnceWith('pages-offline')
        expect(storage.get('lanloft-last-user')).toBe('2')
      })

      it('keeps them at a login of the same user', async () => {
        storage.set('lanloft-last-user', '2')
        vi.mocked(useApiCall).mockResolvedValue(session(2))

        await useUser().login({ username: 'user2', password: 'secret' })

        expect(cacheDelete).not.toHaveBeenCalled()
      })

      it('logs in without the Cache API and without storage', async () => {
        vi.stubGlobal('caches', undefined)
        vi.stubGlobal('localStorage', {
          getItem: () => {
            throw new Error('blocked')
          },
          setItem: () => {
            throw new Error('blocked')
          },
          removeItem: () => {
            throw new Error('blocked')
          },
        })
        vi.mocked(useApiCall).mockResolvedValue(session(2))
        const { user, login } = useUser()

        await login({ username: 'user2', password: 'secret' })

        expect(user.value.isLoggedIn).toBe(true)
      })
    })

    it('should stay logged out when the login failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, login } = useUser()

      expect(await login({ username: 'admin', password: 'wrong' })).toBe(false)
      expect(user.value).toEqual(loggedOutUser)
    })
  })

  describe('register', () => {
    const body = { username: 'admin', password: 'secret' }

    it.each([
      [true, 'register.pending'],
      [false, 'register.active'],
    ])(
      'should toast for the approval %s with %s',
      async (needsApproval, messagePath) => {
        vi.mocked(useApiCall).mockResolvedValue({
          status: UserStatus.REGISTERED,
        })

        await useUser().register(body, needsApproval)

        expect(useApiCall).toHaveBeenCalledWith(
          '/authenticate/register',
          { method: 'post', body },
          messagePath,
        )
      },
    )

    it('should stay logged out while the account waits for the approval', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: UserStatus.REGISTERED,
      })
      const { user, register } = useUser()

      expect(await register(body, true)).toBe(UserStatus.REGISTERED)
      expect(user.value).toEqual(loggedOutUser)
      expect(refreshNuxtData).not.toHaveBeenCalled()
    })

    it('should log in an active account with the session it got', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: UserStatus.ACTIVE,
        session: {
          username: 'admin',
          userId: 1,
          exp: '2026-10-16T12:00:00.000Z',
          mustChangePassword: false,
          isSuper: false,
          permissions,
        },
      })
      const { user, register } = useUser()

      expect(await register(body, false)).toBe(UserStatus.ACTIVE)
      expect(user.value).toEqual(loggedInUser)
      expect(refreshNuxtData).toHaveBeenCalledOnce()
    })

    it('should open the socket again only for an account that is logged in', async () => {
      vi.mocked(useApiCall).mockResolvedValueOnce({
        status: UserStatus.REGISTERED,
      })
      await useUser().register(body, true)
      expect(getReconnectSpy()).not.toHaveBeenCalled()

      vi.mocked(useApiCall).mockResolvedValueOnce({
        status: UserStatus.ACTIVE,
        session: {
          username: 'admin',
          userId: 1,
          exp: '2026-10-16T12:00:00.000Z',
          mustChangePassword: false,
          isSuper: false,
          permissions,
        },
      })
      await useUser().register(body, false)

      expect(getReconnectSpy()).toHaveBeenCalledOnce()
    })

    it('should answer null when the sign-up failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, register } = useUser()

      expect(await register(body, true)).toBeNull()
      expect(user.value).toEqual(loggedOutUser)
    })
  })

  describe('resetState without a Nuxt context', () => {
    it('should reset the home layout when the session ended after an await', async () => {
      const { checkUser } = useUser()
      // the context is gone once the request answered, like on the server
      vi.mocked(useApiCall).mockImplementationOnce(() => {
        vi.stubGlobal('useState', () => {
          throw new Error('nuxt instance unavailable')
        })
        return Promise.resolve({ status: MeStatus.NOT_LOGGED_IN })
      })

      expect(await checkUser()).toBe(false)
    })
  })

  describe('logout', () => {
    it('should log the user out', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      user.value.mustChangePassword = true

      await logout()

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/logout',
        { method: 'post' },
        'logout',
      )
      expect(user.value).toEqual(loggedOutUser)
    })

    it('clears the cached pages at the logout', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      storage.set('lanloft-last-user', '1')
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(cacheDelete).toHaveBeenCalledExactlyOnceWith('pages-offline')
      expect(storage.has('lanloft-last-user')).toBe(false)
    })

    it('should forget the follows of the user who logged out', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }
      useState<readonly string[]>('gameFollows').value = ['Doom']
      useState('gameFollowsLoadFailed').value = true
      useState('gameFollowsCatalog').value = [{ name: 'Doom', etiId: '1' }]

      await logout()

      expect(useState('gameFollows').value).toEqual([])
      expect(useState('gameFollowsLoadFailed').value).toBe(false)
      expect(useState('gameFollowsCatalog').value).toEqual([])
    })

    it('should forget the chat ping preferences of the user who logged out', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }
      useState('chatPingPreferences').value = { mutedAreas: ['chat'] }

      await logout()

      expect(useState('chatPingPreferences').value).toBeNull()
    })

    it('should open the live-updates socket again, so it no longer carries the session', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(getReconnectSpy()).toHaveBeenCalledOnce()
    })

    it('clears the cached pages when the account is gone', async () => {
      storage.set('lanloft-last-user', '1')
      const { user, forgetAccount } = useUser()
      user.value = { ...loggedInUser }

      await forgetAccount()

      expect(cacheDelete).toHaveBeenCalledExactlyOnceWith('pages-offline')
      expect(storage.has('lanloft-last-user')).toBe(false)
    })

    it('should reset the user and drop the subscription in the browser only', async () => {
      const { user, forgetAccount } = useUser()
      user.value = { ...loggedInUser }

      await forgetAccount()

      expect(user.value).toEqual(loggedOutUser)
      expect(forgetNotifications).toHaveBeenCalledExactlyOnceWith(false)
      expect(useApiCall).not.toHaveBeenCalled()
    })

    it('should forget the notifications before the logout request, while the session still exists', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(forgetNotifications).toHaveBeenCalledExactlyOnceWith()
      expect(
        vi.mocked(forgetNotifications).mock.invocationCallOrder[0],
      ).toBeLessThan(vi.mocked(useApiCall).mock.invocationCallOrder[0])
    })

    // the subscription and the switch of an expired session would stay for the next user on this browser
    it('should forget the notifications of an expired session in the browser only', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser, exp: '2026-10-15T11:00:00.000Z' }

      await logout()

      expect(forgetNotifications).toHaveBeenCalledExactlyOnceWith(false)
      // the request goes first, the server rendering needs the Nuxt context an await before it would lose
      expect(vi.mocked(useApiCall).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(forgetNotifications).mock.invocationCallOrder[0],
      )
    })

    it('should not forget the notifications when nobody is logged in', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { logout } = useUser()

      await logout()

      expect(forgetNotifications).not.toHaveBeenCalled()
    })

    // the middleware runs on a navigation only, the next person at the PC would see the page of the one who left
    it('should leave a page a guest may not open for the home page', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      useRoute().path = '/admin/users'
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }
      checkIfRouteIsAllowed.mockReturnValueOnce(false)

      await logout()

      expect(checkIfRouteIsAllowed).toHaveBeenCalledWith('/admin/users')
      expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/')
    })

    it('should check the page with the permissions of a guest', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      useRoute().path = '/general/chat'
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }
      const heldAtTheCheck: unknown[] = []
      checkIfRouteIsAllowed.mockImplementationOnce(() => {
        heldAtTheCheck.push(user.value.permissions)
        return false
      })

      await logout()

      expect(heldAtTheCheck).toEqual([[]])
      expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/')
    })

    it.each([['/profile'], ['/Profile']])(
      'should leave the profile (%s), which no menu entry guards',
      async (path) => {
        vi.mocked(useApiCall).mockResolvedValue(true)
        useRoute().path = path
        const { user, logout } = useUser()
        user.value = { ...loggedInUser }

        await logout()

        expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/')
      },
    )

    // the auth middleware logs out an expired session, where Nuxt warns about useRoute and it reads the page's route
    it('should read the route from the router, not through useRoute', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      useRoute().path = '/admin/users'
      const useRouteSpy = vi.fn()
      vi.stubGlobal('useRoute', useRouteSpy)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }
      checkIfRouteIsAllowed.mockReturnValueOnce(false)

      await logout()

      expect(useRouteSpy).not.toHaveBeenCalled()
      expect(checkIfRouteIsAllowed).toHaveBeenCalledWith('/admin/users')
      expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/')
    })

    it('should stay on a page a guest may open', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      useRoute().path = '/gaming/timetable'
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(checkIfRouteIsAllowed).toHaveBeenCalledWith('/gaming/timetable')
      expect(navigateTo).not.toHaveBeenCalled()
    })

    // the start page's own team or the download counts of an editor would stay for the next one on the browser
    it('should load the data of a page that stays open again as the guest', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      useRoute().path = '/general/downloads'
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(refreshNuxtData).toHaveBeenCalledOnce()
    })

    it('should not load the data of a page it leaves', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      useRoute().path = '/admin/users'
      checkIfRouteIsAllowed.mockReturnValueOnce(false)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/')
      expect(refreshNuxtData).not.toHaveBeenCalled()
    })

    // the session may already be gone, e.g. logged out in another tab, a cookie that survived comes back with checkUser
    it('should log the user out even when the logout failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(user.value).toEqual(loggedOutUser)
    })
  })

  describe('view as', () => {
    const viewedGroup = { permissionGroupId: 3, name: 'Helpers' }

    it('should reload me and reconnect after the view changes', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce({
          status: MeStatus.LOGGED_IN,
          username: 'admin',
          userId: 1,
          exp: '2026-10-16T12:00:00.000Z',
          isSuper: false,
          viewAs: viewedGroup,
          permissions: ['pollVote'],
        })
      const { user, startViewAs } = useUser()

      expect(await startViewAs(3)).toBe(true)

      expect(useApiCall).toHaveBeenNthCalledWith(
        1,
        '/authenticate/view-as',
        { method: 'put', body: { permissionGroupId: 3 } },
        'viewAs',
      )
      expect(useApiCall).toHaveBeenNthCalledWith(
        2,
        '/authenticate/me',
        expect.objectContaining({ method: 'post' }),
        'authenticate.me',
      )
      expect(user.value.viewAs).toEqual(viewedGroup)
      expect(user.value.permissions).toEqual(['pollVote'])
      expect(getReconnectSpy()).toHaveBeenCalledOnce()
    })

    it('should end the view and reload me', async () => {
      vi.mocked(useApiCall).mockResolvedValueOnce(true).mockResolvedValueOnce({
        status: MeStatus.LOGGED_IN,
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        isSuper: false,
        viewAs: null,
        permissions,
      })
      const { user, endViewAs } = useUser()
      user.value.viewAs = viewedGroup

      expect(await endViewAs()).toBe(true)

      expect(useApiCall).toHaveBeenNthCalledWith(
        1,
        '/authenticate/view-as',
        { method: 'delete' },
        'viewAs',
      )
      expect(user.value.viewAs).toBeNull()
      expect(getReconnectSpy()).toHaveBeenCalledOnce()
    })

    const meOfView = {
      status: MeStatus.LOGGED_IN,
      username: 'admin',
      userId: 1,
      exp: '2026-10-16T12:00:00.000Z',
      isSuper: false,
      viewAs: viewedGroup,
      permissions: ['pollVote'],
    }

    it('should leave a page the viewed group does not hold for the home page', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(meOfView)
      useRoute().path = '/admin/permissionGroups'
      checkIfRouteIsAllowed.mockReturnValueOnce(false)
      const { startViewAs } = useUser()

      await startViewAs(3)

      expect(navigateTo).toHaveBeenCalledWith('/')
      expect(useNuxtApp().$i18n.t).toHaveBeenCalledWith('pageNoLongerAllowed')
      expect(refreshNuxtData).not.toHaveBeenCalled()
    })

    it('should load the data of a page that stays open again', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(meOfView)
      useRoute().path = '/'
      checkIfRouteIsAllowed.mockReturnValueOnce(true)
      const { startViewAs } = useUser()

      await startViewAs(3)

      expect(navigateTo).not.toHaveBeenCalled()
      expect(refreshNuxtData).toHaveBeenCalledOnce()
    })

    it('should tell when the new view could not be read', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(null)
      const { startViewAs } = useUser()

      expect(await startViewAs(3)).toBe(false)

      expect(navigateTo).not.toHaveBeenCalled()
      expect(refreshNuxtData).not.toHaveBeenCalled()
      expect(useNuxtApp().$i18n.t).toHaveBeenCalledWith(
        'layout.viewAs.checkFailed',
      )
    })

    it('should keep the state and the socket when the view is refused', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, startViewAs } = useUser()

      expect(await startViewAs(1)).toBe(false)

      expect(useApiCall).toHaveBeenCalledOnce()
      expect(user.value.viewAs).toBeNull()
      expect(getReconnectSpy()).not.toHaveBeenCalled()
    })
  })

  describe('checkUser', () => {
    it('clears the cached pages when the session ended elsewhere', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.NOT_LOGGED_IN,
      })
      storage.set('lanloft-last-user', '1')
      const { user, checkUser } = useUser()
      user.value = { ...loggedInUser }

      expect(await checkUser()).toBe(false)

      expect(cacheDelete).toHaveBeenCalledExactlyOnceWith('pages-offline')
      expect(storage.has('lanloft-last-user')).toBe(false)
    })

    it('clears the cached pages of a user whose session ended while the browser was closed', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.NOT_LOGGED_IN,
      })
      storage.set('lanloft-last-user', '1')

      // a fresh load: the state starts logged out
      expect(await useUser().checkUser()).toBe(false)

      expect(cacheDelete).toHaveBeenCalledExactlyOnceWith('pages-offline')
      expect(storage.has('lanloft-last-user')).toBe(false)
    })

    it('keeps the cached pages of a guest who never logged in', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.NOT_LOGGED_IN,
      })

      expect(await useUser().checkUser()).toBe(false)

      expect(cacheDelete).not.toHaveBeenCalled()
    })

    it('should restore the session with the cookie of the request', async () => {
      vi.mocked(useRequestHeaders).mockReturnValue({ cookie: 'token=abc' })
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.LOGGED_IN,
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        permissions,
      })
      const { user, checkUser } = useUser()

      expect(await checkUser()).toBe(true)

      expect(useRequestHeaders).toHaveBeenCalledWith(['cookie'])
      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/me',
        { method: 'post', headers: { cookie: 'token=abc' } },
        'authenticate.me',
      )
      expect(user.value).toEqual(loggedInUser)
    })

    it('should keep that the user has to change the password', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.LOGGED_IN,
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        mustChangePassword: true,
        isSuper: false,
        permissions,
      })
      const { user, checkUser } = useUser()

      await checkUser()

      expect(user.value.mustChangePassword).toBe(true)
    })

    // a backend from before the flag sends none, which doesn't hold the user on the profile
    it('should not hold the user on the profile when me sends no flag', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.LOGGED_IN,
        username: 'admin',
        userId: 1,
        exp: '2026-10-16T12:00:00.000Z',
        permissions,
      })
      const { user, checkUser } = useUser()
      user.value.mustChangePassword = true

      await checkUser()

      expect(user.value.mustChangePassword).toBe(false)
    })

    it.each([
      ['the request failed', null],
      [
        'nobody is logged in',
        { status: MeStatus.NOT_LOGGED_IN, permissions: [] },
      ],
    ])('should stay logged out when %s', async (_, response) => {
      vi.mocked(useApiCall).mockResolvedValue(response)
      const { user, checkUser } = useUser()

      expect(await checkUser()).toBe(false)

      expect(useApiCall).toHaveBeenCalledTimes(1)
      expect(user.value).toEqual(loggedOutUser)
    })

    // a logout in another tab ended the session this tab still shows
    it('should log out a user whose session ended elsewhere', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        status: MeStatus.NOT_LOGGED_IN,
        permissions: [],
      })
      const { user, checkUser } = useUser()
      user.value = { ...loggedInUser }

      expect(await checkUser()).toBe(false)

      expect(user.value).toEqual(loggedOutUser)
    })

    it('should keep the user when the request failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, checkUser } = useUser()
      user.value = { ...loggedInUser }

      expect(await checkUser()).toBe(false)

      expect(user.value).toEqual(loggedInUser)
    })

    it.each([
      ['is invalid', { status: MeStatus.INVALID, permissions: [] }],
      [
        'has expired',
        {
          status: MeStatus.LOGGED_IN,
          username: 'admin',
          userId: 1,
          exp: '2026-10-15T12:00:00.000Z',
          permissions,
        },
      ],
    ])('should log out when the session %s', async (_, response) => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(response)
        .mockResolvedValueOnce(true)
      const { user, checkUser } = useUser()

      expect(await checkUser()).toBe(false)

      expect(useApiCall).toHaveBeenLastCalledWith(
        '/authenticate/logout',
        { method: 'post' },
        'logout',
      )
      expect(user.value).toEqual(loggedOutUser)
    })
  })

  describe('changePassword', () => {
    const body = { currentPassword: 'old-secret', newPassword: 'new-secret' }

    it('should change the password and drop the flag', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce(null)
      const { user, changePassword } = useUser()
      user.value = { ...loggedInUser, mustChangePassword: true }

      expect(await changePassword(body)).toBe(true)

      expect(useApiCall).toHaveBeenCalledWith(
        '/profile/password',
        { method: 'put', body },
        'pages.profile.changePassword',
      )
      expect(user.value.mustChangePassword).toBe(false)
    })

    // the change set a new cookie, whose expiry only me tells
    it('should reload the user with the new session end', async () => {
      vi.mocked(useApiCall).mockResolvedValueOnce({}).mockResolvedValueOnce({
        status: MeStatus.LOGGED_IN,
        username: 'admin',
        userId: 1,
        exp: '2026-10-17T12:00:00.000Z',
        mustChangePassword: false,
        isSuper: false,
        permissions,
      })
      const { user, changePassword } = useUser()
      user.value = { ...loggedInUser, mustChangePassword: true }

      await changePassword(body)

      expect(useApiCall).toHaveBeenLastCalledWith(
        '/authenticate/me',
        expect.objectContaining({ method: 'post' }),
        'authenticate.me',
      )
      expect(user.value).toEqual({
        ...loggedInUser,
        exp: '2026-10-17T12:00:00.000Z',
      })
    })

    it('should keep the flag when the change failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, changePassword } = useUser()
      user.value = { ...loggedInUser, mustChangePassword: true }

      expect(await changePassword(body)).toBe(false)

      expect(user.value.mustChangePassword).toBe(true)
    })
  })

  describe('isExpired', () => {
    // now is 2026-10-15T12:00:00.000Z
    it.each([
      [null, false],
      ['2026-10-15T12:00:01.000Z', false],
      ['2026-10-15T12:00:00.000Z', true],
      ['2026-10-15T11:59:59.000Z', true],
    ])('should report the expiry %s as expired: %s', (exp, expected) => {
      const { user, isExpired } = useUser()

      user.value.exp = exp

      expect(isExpired.value).toBe(expected)
    })
  })
})
