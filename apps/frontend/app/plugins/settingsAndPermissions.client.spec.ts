import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'
import useTypes from '~/composables/useTypes'
import useUser from '~/composables/useUser'
import useToast from '~/composables/utils/useToast'
import settingsAndPermissions from './settingsAndPermissions.client'

vi.mock('~/composables/useSettings', () => ({ default: vi.fn() }))
vi.mock('~/composables/usePermissions', () => ({ default: vi.fn() }))
vi.mock('~/composables/useTypes', () => ({ default: vi.fn() }))
vi.mock('~/composables/useUser', () => ({
  default: vi.fn(),
  PROFILE_PATH: '/profile',
}))

describe('settingsAndPermissions plugin', () => {
  const getSettings = vi.fn()
  const checkUser = vi.fn()
  const getTypes = vi.fn()
  const checkIfRouteIsAllowed = vi.fn(() => true)
  const user = ref({ isLoggedIn: true, mustChangePassword: false })
  const listeners = new Map<LiveUpdateTopic, () => void>()
  const sessionEndedListeners = new Set<() => void>()
  const endSession = () => {
    sessionEndedListeners.forEach((listener) => {
      listener()
    })
  }
  const nuxtApp = {
    $i18n: { t: (key: string) => key },
    runWithContext: <T>(run: () => T) => run(),
    $liveUpdates: {
      subscribe: (topic: LiveUpdateTopic, listener: () => void) => {
        listeners.set(topic, listener)
        return () => undefined
      },
      onSessionEnded: (listener: () => void) => {
        sessionEndedListeners.add(listener)
        return () => undefined
      },
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    listeners.clear()
    sessionEndedListeners.clear()
    user.value.isLoggedIn = true
    user.value.mustChangePassword = false
    vi.mocked(useSettings).mockReturnValue({
      getSettings,
    } as unknown as ReturnType<typeof useSettings>)
    checkIfRouteIsAllowed.mockReturnValue(true)
    getSettings.mockResolvedValue(undefined)
    checkUser.mockResolvedValue(undefined)
    getTypes.mockResolvedValue(undefined)
    vi.mocked(useTypes).mockReturnValue({
      getTypes,
    } as unknown as ReturnType<typeof useTypes>)
    useRoute().path = '/admin/games'
    vi.mocked(usePermissions).mockReturnValue({
      checkIfRouteIsAllowed,
    } as unknown as ReturnType<typeof usePermissions>)
    vi.mocked(useUser).mockReturnValue({
      user,
      checkUser,
    } as unknown as ReturnType<typeof useUser>)
    void settingsAndPermissions(
      nuxtApp as unknown as ReturnType<typeof useNuxtApp>,
    )
  })

  it('should reload the settings on SETTINGS', () => {
    listeners.get(LiveUpdateTopic.SETTINGS)!()

    expect(getSettings).toHaveBeenCalledOnce()
    expect(checkUser).not.toHaveBeenCalled()
  })

  it('should check the user again on PERMISSIONS', () => {
    listeners.get(LiveUpdateTopic.PERMISSIONS)!()

    expect(checkUser).toHaveBeenCalledOnce()
    expect(getSettings).not.toHaveBeenCalled()
  })

  it('should leave a guest alone on PERMISSIONS', () => {
    user.value.isLoggedIn = false

    listeners.get(LiveUpdateTopic.PERMISSIONS)!()

    expect(checkUser).not.toHaveBeenCalled()
  })

  it('should reload the types on PERMISSION_GROUPS, so the view-as picker lists the current groups', () => {
    listeners.get(LiveUpdateTopic.PERMISSION_GROUPS)!()

    expect(getTypes).toHaveBeenCalledOnce()
    expect(checkUser).not.toHaveBeenCalled()
  })

  it('should leave a guest alone on PERMISSION_GROUPS', () => {
    user.value.isLoggedIn = false

    listeners.get(LiveUpdateTopic.PERMISSION_GROUPS)!()

    expect(getTypes).not.toHaveBeenCalled()
  })

  it('should send the viewer home once the open page is revoked by a permission', async () => {
    checkIfRouteIsAllowed.mockReturnValue(false)

    listeners.get(LiveUpdateTopic.PERMISSIONS)!()
    await flushPromises()

    expect(checkIfRouteIsAllowed).toHaveBeenCalledWith('/admin/games')
    expect(navigateTo).toHaveBeenCalledWith('/')
    expect(useToast().message.value).toBe('pageNoLongerAllowed')
  })

  it('should send the viewer away once the open page is switched off in the settings', async () => {
    checkIfRouteIsAllowed.mockReturnValue(false)

    listeners.get(LiveUpdateTopic.SETTINGS)!()
    await flushPromises()

    expect(navigateTo).toHaveBeenCalledWith('/')
  })

  it('should keep a guest on the error page of a refused page, which offers the login', async () => {
    checkIfRouteIsAllowed.mockReturnValue(false)
    useError().value = createError({ status: 403 })

    listeners.get(LiveUpdateTopic.SETTINGS)!()
    await flushPromises()

    expect(navigateTo).not.toHaveBeenCalled()
    expect(useToast().active.value).toBe(false)
  })

  it('should keep the viewer on a page that is still allowed', async () => {
    listeners.get(LiveUpdateTopic.PERMISSIONS)!()
    listeners.get(LiveUpdateTopic.SETTINGS)!()
    await flushPromises()

    expect(navigateTo).not.toHaveBeenCalled()
    expect(useToast().active.value).toBe(false)
  })

  it('should check the route only after the reload has finished', async () => {
    checkIfRouteIsAllowed.mockReturnValue(false)
    let finish: () => void = () => undefined
    checkUser.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve
      }),
    )

    listeners.get(LiveUpdateTopic.PERMISSIONS)!()
    await flushPromises()
    expect(navigateTo).not.toHaveBeenCalled()

    finish()
    await flushPromises()
    expect(navigateTo).toHaveBeenCalledWith('/')
  })

  it('should send the user to the profile once an admin requires a new password', async () => {
    checkUser.mockImplementation(() => {
      user.value.mustChangePassword = true
      return Promise.resolve(true)
    })

    listeners.get(LiveUpdateTopic.PERMISSIONS)!()
    await flushPromises()

    expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/profile')
    expect(useToast().active.value).toBe(false)
  })

  it('should keep the user on the profile when a new password is required', async () => {
    user.value.mustChangePassword = true
    useRoute().path = '/profile'

    listeners.get(LiveUpdateTopic.PERMISSIONS)!()
    await flushPromises()

    expect(navigateTo).not.toHaveBeenCalled()
  })

  describe('session ended in another tab', () => {
    it.each([true, false])(
      'should check the user again when logged in is %s, as the cookie changed',
      (isLoggedIn) => {
        user.value.isLoggedIn = isLoggedIn

        endSession()

        expect(checkUser).toHaveBeenCalledOnce()
        expect(getSettings).not.toHaveBeenCalled()
      },
    )

    it('should send the viewer home once the open page is no longer allowed for the new user', async () => {
      checkIfRouteIsAllowed.mockReturnValue(false)

      endSession()
      await flushPromises()

      expect(navigateTo).toHaveBeenCalledWith('/')
      expect(refreshNuxtData).not.toHaveBeenCalled()
    })

    it('should load the data of a page that stays open again for the new session', async () => {
      endSession()
      await flushPromises()

      expect(refreshNuxtData).toHaveBeenCalledOnce()
      expect(navigateTo).not.toHaveBeenCalled()
      // the data is asked for once the new user is known, or it would come for the old session again
      expect(checkUser.mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(refreshNuxtData).mock.invocationCallOrder[0],
      )
    })

    it('should send the user to the profile when the new session must change its password', async () => {
      checkUser.mockImplementation(() => {
        user.value.mustChangePassword = true
        return Promise.resolve(true)
      })

      endSession()
      await flushPromises()

      expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/profile')
      expect(refreshNuxtData).not.toHaveBeenCalled()
    })
  })

  it('should leave the data of the page alone on PERMISSIONS', async () => {
    listeners.get(LiveUpdateTopic.PERMISSIONS)?.()
    await flushPromises()

    expect(checkUser).toHaveBeenCalledOnce()
    expect(refreshNuxtData).not.toHaveBeenCalled()
  })
})
