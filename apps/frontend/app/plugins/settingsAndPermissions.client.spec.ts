import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import settingsAndPermissions from './settingsAndPermissions.client'

vi.mock('~/composables/useSettings', () => ({ default: vi.fn() }))
vi.mock('~/composables/useUser', () => ({ default: vi.fn() }))

describe('settingsAndPermissions plugin', () => {
  const getSettings = vi.fn()
  const checkUser = vi.fn()
  const user = ref({ isLoggedIn: true })
  const listeners = new Map<LiveUpdateTopic, () => void>()
  const nuxtApp = {
    $liveUpdates: {
      subscribe: (topic: LiveUpdateTopic, listener: () => void) => {
        listeners.set(topic, listener)
        return () => undefined
      },
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    listeners.clear()
    user.value.isLoggedIn = true
    vi.mocked(useSettings).mockReturnValue({
      getSettings,
    } as unknown as ReturnType<typeof useSettings>)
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
})
