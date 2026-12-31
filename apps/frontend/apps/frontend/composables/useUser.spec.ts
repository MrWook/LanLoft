import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MeStatus } from '@repo/shared/src/api/authenticate/me.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from './useUser'

vi.mock('~/composables/utils/useApiCall')

const permissions = [
  {
    name: 'usersEdit',
    method: 'PUT',
    url: '/api/admin/users/:id',
    isPermissionNeeded: true,
  },
]
const loggedInUser = {
  username: 'admin',
  userId: 1,
  exp: '2026-10-16T12:00:00.000Z',
  isLoggedIn: true,
  permissions,
}
const loggedOutUser = {
  username: null,
  userId: null,
  exp: null,
  isLoggedIn: false,
  permissions: [],
}

describe('useUser', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-15T12:00:00.000Z'))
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

    it('should stay logged out when the login failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, login } = useUser()

      expect(await login({ username: 'admin', password: 'wrong' })).toBe(false)
      expect(user.value).toEqual(loggedOutUser)
    })
  })

  describe('logout', () => {
    it('should log the user out', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/logout',
        { method: 'post' },
        'logout',
      )
      expect(user.value).toEqual(loggedOutUser)
    })

    it('should stay logged in when the logout failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { user, logout } = useUser()
      user.value = { ...loggedInUser }

      await logout()

      expect(user.value).toEqual(loggedInUser)
    })
  })

  describe('checkUser', () => {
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
      expect(useApiCall).toHaveBeenCalledWith('/authenticate/me', {
        method: 'post',
        headers: { cookie: 'token=abc' },
      })
      expect(user.value).toEqual(loggedInUser)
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
