import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import authMiddleware from './auth.global'
import setMenu from '~~/tests/utils/setMenu'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/utils/useApiCall')

const route = (fullPath: string) => {
  const [path] = fullPath.split('?')
  return { path, fullPath } as RouteLocationNormalized
}

describe('auth.global middleware', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-15T12:00:00.000Z'))
    vi.mocked(useApiCall).mockResolvedValue(true)
    setMenu([
      {
        id: 1,
        key: 'rules',
        isActive: true,
        props: { to: '/general/rules' },
      },
      {
        id: 2,
        key: 'users',
        isActive: true,
        needPermission: true,
        permissionRouteName: 'usersList',
        props: { to: '/admin/users' },
      },
    ])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(['/', '/general/rules', '/gaming/unknown'])(
    'should let everybody navigate to %s',
    async (path) => {
      expect(await authMiddleware(route(path), route('/'))).toBeUndefined()

      expect(navigateTo).not.toHaveBeenCalled()
      expect(abortNavigation).not.toHaveBeenCalled()
    },
  )

  it('should let a user with permission navigate to a protected page', async () => {
    grantPermissions('usersList')

    expect(
      await authMiddleware(route('/admin/users'), route('/')),
    ).toBeUndefined()

    expect(abortNavigation).not.toHaveBeenCalled()
  })

  it('should abort navigating to a protected page without permission', async () => {
    await authMiddleware(route('/admin/users'), route('/general/rules'))

    expect(abortNavigation).toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
  })

  // the i18n module serves every page under the English prefix too, which no menu entry names
  it('should abort navigating to the English copy of a protected page without permission', async () => {
    await authMiddleware(route('/en/admin/users'), route('/general/rules'))

    expect(abortNavigation).toHaveBeenCalled()
  })

  it('should send a logged out visitor from the English profile home', async () => {
    await authMiddleware(route('/en/profile'), route('/en/profile'))

    expect(navigateTo).toHaveBeenCalledWith('/')
  })

  it('should send a protected page without permission home on page load', async () => {
    // on page load (or a reload) from and to are the same route
    await authMiddleware(
      route('/admin/users?tab=1'),
      route('/admin/users?tab=1'),
    )

    expect(navigateTo).toHaveBeenCalledWith('/')
    expect(abortNavigation).not.toHaveBeenCalled()
  })

  describe('on the English pages', () => {
    beforeEach(() => {
      useNuxtApp().$i18n.locale.value = 'en'
    })

    it('should send a protected page without permission to the English home on page load', async () => {
      await authMiddleware(route('/en/admin/users'), route('/en/admin/users'))

      expect(navigateTo).toHaveBeenCalledWith('/en')
    })

    it('should send a user with a password to change to the English profile', async () => {
      useUser().user.value.mustChangePassword = true
      grantPermissions()

      await authMiddleware(route('/en/general/rules'), route('/en'))

      expect(navigateTo).toHaveBeenCalledWith('/en/profile')
    })

    it('should send a visitor with an expired session to the English home', async () => {
      grantPermissions('usersList')
      useUser().user.value.exp = '2026-10-15T11:00:00.000Z'

      await authMiddleware(route('/en/admin/users'), route('/en'))

      expect(navigateTo).toHaveBeenCalledWith('/en')
    })
  })

  describe('with a password to change', () => {
    beforeEach(() => {
      grantPermissions('usersList')
      useUser().user.value.mustChangePassword = true
    })

    it.each(['/', '/general/rules', '/admin/users'])(
      'should send the user from %s to the profile',
      async (path) => {
        await authMiddleware(route(path), route('/'))

        expect(navigateTo).toHaveBeenCalledWith('/profile')
      },
    )

    it('should let the user onto the profile', async () => {
      expect(
        await authMiddleware(route('/profile'), route('/')),
      ).toBeUndefined()

      expect(navigateTo).not.toHaveBeenCalled()
    })

    it('should send the user home rather than to the profile once the session has expired', async () => {
      useUser().user.value.exp = '2026-10-15T11:00:00.000Z'

      await authMiddleware(route('/admin/users'), route('/'))

      expect(navigateTo).toHaveBeenCalledWith('/')
      expect(navigateTo).not.toHaveBeenCalledWith('/profile')
    })
  })

  it('should send a logged out visitor from the profile home', async () => {
    await authMiddleware(route('/profile'), route('/profile'))

    expect(navigateTo).toHaveBeenCalledWith('/')
  })

  it('should let a logged in user onto the profile', async () => {
    grantPermissions()

    expect(await authMiddleware(route('/profile'), route('/'))).toBeUndefined()

    expect(navigateTo).not.toHaveBeenCalled()
    expect(abortNavigation).not.toHaveBeenCalled()
  })

  describe('with an expired session', () => {
    beforeEach(() => {
      grantPermissions('usersList')
      useUser().user.value.exp = '2026-10-15T11:00:00.000Z'
    })

    it('should log out and send the user home', async () => {
      await authMiddleware(route('/admin/users'), route('/general/rules'))

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/logout',
        { method: 'post' },
        'logout',
      )
      expect(navigateTo).toHaveBeenCalledWith('/')
    })

    it('should log out without redirecting when going home', async () => {
      expect(
        await authMiddleware(route('/'), route('/admin/users')),
      ).toBeUndefined()

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/logout',
        { method: 'post' },
        'logout',
      )
      expect(navigateTo).not.toHaveBeenCalled()
    })
  })
})
