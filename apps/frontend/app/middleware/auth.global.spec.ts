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

  it.each([
    ['a click in the app', '/general/rules'],
    ['a page load', '/admin/users?tab=1'],
  ])(
    'should show the error page for a protected page without permission on %s',
    async (_, from) => {
      await authMiddleware(route('/admin/users?tab=1'), route(from))

      expect(createError).toHaveBeenCalledWith({
        status: 403,
        fatal: true,
        data: { path: '/admin/users?tab=1' },
      })
      expect(abortNavigation).toHaveBeenCalledWith(
        vi.mocked(createError).mock.results[0].value,
      )
      expect(navigateTo).not.toHaveBeenCalled()
    },
  )

  it('should replace the error shown for a page refused before', async () => {
    useError().value = createError({ status: 403 })

    await authMiddleware(route('/admin/users'), route('/general/rules'))

    expect(clearError).toHaveBeenCalledOnce()
    expect(useError().value).toBeUndefined()
    expect(abortNavigation).toHaveBeenCalled()
  })

  it('should leave the errors alone when nothing was shown', async () => {
    await authMiddleware(route('/admin/users'), route('/'))

    expect(clearError).not.toHaveBeenCalled()
  })

  it('should answer a page switched off in the menu as missing, also with the permission', async () => {
    grantPermissions('usersList')
    setMenu([
      {
        id: 2,
        key: 'users',
        isActive: false,
        needPermission: true,
        permissionRouteName: 'usersList',
        props: { to: '/admin/users' },
      },
    ])

    await authMiddleware(route('/admin/users'), route('/'))

    expect(createError).toHaveBeenCalledWith({
      status: 404,
      fatal: true,
      data: { path: '/admin/users' },
    })
    expect(abortNavigation).toHaveBeenCalled()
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
